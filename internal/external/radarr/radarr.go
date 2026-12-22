package radarr

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"

	apperrors "github.com/glefebvre/stalkeer/internal/apperrors"
	"github.com/glefebvre/stalkeer/internal/circuitbreaker"
	"github.com/glefebvre/stalkeer/internal/external/httpclient"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/retry"
)

// Client represents a Radarr API client
type Client struct {
	http *httpclient.Client
}

// Config holds Radarr client configuration
type Config struct {
	BaseURL     string
	APIKey      string
	Timeout     time.Duration
	RetryConfig retry.Config
	Logger      *logger.Logger

	// Breaker protects every call this client makes, shared across every
	// client built for the same long-lived owner (see
	// internal/external/httpclient.Client.Breaker). Nil means unprotected.
	Breaker *circuitbreaker.CircuitBreaker
}

// Movie represents a Radarr movie
type Movie struct {
	ID               int       `json:"id"`
	Title            string    `json:"title"`
	Year             int       `json:"year"`
	TvdbID           int       `json:"tvdbId"`
	TMDBID           int       `json:"tmdbId"`
	IMDBID           string    `json:"imdbId"`
	Path             string    `json:"path"`
	Monitored        bool      `json:"monitored"`
	HasFile          bool      `json:"hasFile"`
	SizeOnDisk       int64     `json:"sizeOnDisk"`
	Added            time.Time `json:"added"`
	QualityProfileID int       `json:"qualityProfileId"`
	Images           []Image   `json:"images"`
}

// Image is one artwork of a movie, with the address Radarr took it from.
type Image struct {
	CoverType string `json:"coverType"`
	RemoteURL string `json:"remoteUrl"`
}

// TMDBPosterPath returns the TMDB path of the movie's poster, or "" when Radarr
// reports no poster served by TMDB's image host.
func (m Movie) TMDBPosterPath() string {
	for _, image := range m.Images {
		if !strings.EqualFold(image.CoverType, "poster") {
			continue
		}
		u, err := url.Parse(image.RemoteURL)
		if err != nil || u.Host != "image.tmdb.org" {
			continue
		}
		if file := path.Base(u.Path); file != "." && file != "/" {
			return "/" + file
		}
	}
	return ""
}

// FetchOptions controls how many records are fetched. Limit 0 means unlimited.
type FetchOptions struct {
	Limit int
}

// New creates a new Radarr client
func New(cfg Config) *Client {
	if cfg.Timeout == 0 {
		cfg.Timeout = 30 * time.Second
	}

	if cfg.RetryConfig.MaxAttempts == 0 {
		cfg.RetryConfig = retry.DefaultConfig()
	}

	return &Client{
		http: httpclient.New(cfg.BaseURL, cfg.APIKey, cfg.Timeout, cfg.RetryConfig, cfg.Logger, cfg.Breaker),
	}
}

// Ping reports whether Radarr's health endpoint answers. See httpclient.Client.Ping.
func (c *Client) Ping(ctx context.Context) error {
	return c.http.Ping(ctx)
}

// GetMissingMovies retrieves all monitored movies that are not downloaded by paginating
// the wanted/missing endpoint with server-side filtering.
// GetMissingMovies retrieves missing movies by paginating the wanted/missing
// endpoint. Pagination stops when all records are fetched or opts.Limit is reached
// (0 = unlimited).
func (c *Client) GetMissingMovies(ctx context.Context, opts FetchOptions) ([]Movie, error) {
	const ps = 1000
	var all []Movie
	for page := 1; ; page++ {
		endpoint := fmt.Sprintf("/api/v3/wanted/missing?page=%d&pageSize=%d&sortKey=title&sortDirection=ascending", page, ps)

		var records []Movie
		var total int
		err := retry.Do(ctx, c.http.Retry, func() error {
			r, t, err := c.getPagedMovies(ctx, endpoint)
			if err != nil {
				return err
			}
			records = r
			total = t
			return nil
		}, apperrors.IsRetryable)

		if err != nil {
			return nil, apperrors.ExternalServiceError("radarr", "failed to get missing movies", err)
		}

		all = append(all, records...)

		if c.http.Logger != nil {
			c.http.Logger.Info(fmt.Sprintf("radarr: fetched page %d (%d/%d movies)", page, len(all), total))
		}

		if opts.Limit > 0 && len(all) >= opts.Limit {
			all = all[:opts.Limit]
			break
		}
		if len(all) >= total || len(records) == 0 {
			break
		}
	}
	return all, nil
}

// GetAllMovies retrieves every movie known to Radarr in a single call, regardless
// of monitored/hasFile status. Unlike GetMissingMovies (which paginates the
// wanted/missing endpoint and only returns eligible-for-download movies), this
// returns the full lightweight catalog so callers can decide which subset
// (e.g. monitored-only) and which page to work with.
func (c *Client) GetAllMovies(ctx context.Context) ([]Movie, error) {
	endpoint := "/api/v3/movie"

	var movies []Movie
	err := retry.Do(ctx, c.http.Retry, func() error {
		m, err := c.getMovies(ctx, endpoint)
		if err != nil {
			return err
		}
		movies = m
		return nil
	}, apperrors.IsRetryable)

	if err != nil {
		return nil, apperrors.ExternalServiceError("radarr", "failed to get all movies", err)
	}

	return movies, nil
}

// GetMovieDetails retrieves detailed information for a specific movie
func (c *Client) GetMovieDetails(ctx context.Context, id int) (*Movie, error) {
	endpoint := fmt.Sprintf("/api/v3/movie/%d", id)

	var movie Movie
	err := retry.Do(ctx, c.http.Retry, func() error {
		m, err := c.getMovie(ctx, endpoint)
		if err != nil {
			return err
		}
		movie = *m
		return nil
	}, apperrors.IsRetryable)

	if err != nil {
		return nil, apperrors.ExternalServiceError("radarr", "failed to get movie details", err)
	}

	return &movie, nil
}

// GetMovieByTMDBID looks up a movie directly by TMDB ID, independent of the
// missing/wanted list, so it also finds movies that already have a file.
// Returns (nil, nil) when Radarr has no matching movie (a distinguishable
// "not found" outcome), and (nil, err) when the lookup itself fails.
func (c *Client) GetMovieByTMDBID(ctx context.Context, tmdbID int) (*Movie, error) {
	endpoint := fmt.Sprintf("/api/v3/movie?tmdbId=%d", tmdbID)

	var movies []Movie
	err := retry.Do(ctx, c.http.Retry, func() error {
		m, err := c.getMovies(ctx, endpoint)
		if err != nil {
			return err
		}
		movies = m
		return nil
	}, apperrors.IsRetryable)

	if err != nil {
		return nil, apperrors.ExternalServiceError("radarr", "failed to get movie by tmdb id", err)
	}

	if len(movies) == 0 {
		return nil, nil
	}

	return &movies[0], nil
}

// rescanMovieCommand is the /api/v3/command request body Radarr expects to
// queue an on-demand rescan of a single movie's files, matching Radarr's
// RescanMovieCommand (field MovieId, serialized camelCase as movieId per
// Radarr's JSON conventions - confirmed against Radarr's source, not merely
// assumed).
type rescanMovieCommand struct {
	Name    string `json:"name"`
	MovieID int    `json:"movieId"`
}

// RescanMovie requests Radarr to rescan/refresh a specific movie's files, so
// its missing/has-file status updates promptly instead of waiting for
// Radarr's own periodic library scan. Best-effort: callers should treat a
// non-nil error as non-fatal to the caller's own run.
func (c *Client) RescanMovie(ctx context.Context, movieID int) error {
	endpoint := "/api/v3/command"

	err := retry.Do(ctx, c.http.Retry, func() error {
		return httpclient.Post(ctx, c.http, endpoint, rescanMovieCommand{Name: "RescanMovie", MovieID: movieID})
	}, apperrors.IsRetryable)

	if err != nil {
		return apperrors.ExternalServiceError("radarr", "failed to request movie rescan", err)
	}

	return nil
}

// refreshMovieCommand is the /api/v3/command request body Radarr expects to
// queue "Refresh & Scan" for specific movies, matching Radarr's
// RefreshMovieCommand (field MovieIds, a List<int>, serialized camelCase as
// movieIds - confirmed against Radarr's source, not merely assumed). Unlike
// RescanMovieCommand's single MovieId, this one takes a list.
type refreshMovieCommand struct {
	Name     string `json:"name"`
	MovieIDs []int  `json:"movieIds"`
}

// RefreshMovie requests Radarr's "Refresh & Scan" (metadata refresh plus disk
// scan) for a specific movie. Used by the on-demand keep-one duplicate action;
// the post-download path keeps using the lighter RescanMovie. Best-effort:
// callers should treat a non-nil error as non-fatal.
func (c *Client) RefreshMovie(ctx context.Context, movieID int) error {
	endpoint := "/api/v3/command"

	err := retry.Do(ctx, c.http.Retry, func() error {
		return httpclient.Post(ctx, c.http, endpoint, refreshMovieCommand{Name: "RefreshMovie", MovieIDs: []int{movieID}})
	}, apperrors.IsRetryable)

	if err != nil {
		return apperrors.ExternalServiceError("radarr", "failed to request movie refresh", err)
	}

	return nil
}

// UpdateMovie updates a movie in Radarr
func (c *Client) UpdateMovie(ctx context.Context, movie *Movie) error {
	endpoint := fmt.Sprintf("/api/v3/movie/%d", movie.ID)

	err := retry.Do(ctx, c.http.Retry, func() error {
		return c.putMovie(ctx, endpoint, movie)
	}, apperrors.IsRetryable)

	if err != nil {
		return apperrors.ExternalServiceError("radarr", "failed to update movie", err)
	}

	return nil
}

// StatusError wraps a non-2xx HTTP response so callers can distinguish an
// authorization failure (401) from other reachability failures without
// parsing message strings. StatusCode() satisfies the structural
// `interface{ StatusCode() int }` the aggregation endpoint's classifier
// checks for, without that package needing to import radarr.
type StatusError struct {
	Code int
	Body string
}

func (e *StatusError) Error() string {
	return fmt.Sprintf("unexpected status code %d: %s", e.Code, e.Body)
}

// StatusCode returns the HTTP status code that produced this error.
func (e *StatusError) StatusCode() int {
	return e.Code
}

// SystemStatus performs a lightweight, unretried reachability check against
// Radarr's own system/status endpoint - the same call Radarr's UI uses to
// confirm connectivity. Unlike the other client methods, it does not go
// through retry.Do: a diagnostic check must fail fast under the caller's ctx
// deadline rather than retry like a real data fetch. The whole check runs
// through the client's circuit breaker (when configured): if the breaker is
// already open, this returns circuitbreaker.ErrOpenState without making the
// request at all.
func (c *Client) SystemStatus(ctx context.Context) error {
	req, err := c.newRequest(ctx, "GET", "/api/v3/system/status", nil)
	if err != nil {
		return err
	}

	return c.http.Execute(func() error {
		resp, err := c.http.HTTP.Do(req)
		if err != nil {
			return err
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			body, _ := io.ReadAll(resp.Body)
			return &StatusError{Code: resp.StatusCode, Body: string(body)}
		}

		return nil
	})
}

func (c *Client) getPagedMovies(ctx context.Context, endpoint string) ([]Movie, int, error) {
	return httpclient.GetPage[Movie](ctx, c.http, endpoint)
}

func (c *Client) getMovies(ctx context.Context, endpoint string) ([]Movie, error) {
	return httpclient.Get[[]Movie](ctx, c.http, endpoint)
}

func (c *Client) getMovie(ctx context.Context, endpoint string) (*Movie, error) {
	movie, err := httpclient.Get[Movie](ctx, c.http, endpoint)
	if err != nil {
		return nil, err
	}
	return &movie, nil
}

func (c *Client) putMovie(ctx context.Context, endpoint string, movie *Movie) error {
	return httpclient.Put(ctx, c.http, endpoint, movie)
}

func (c *Client) newRequest(ctx context.Context, method, endpoint string, body interface{}) (*http.Request, error) {
	return c.http.NewRequest(ctx, method, endpoint, body)
}
