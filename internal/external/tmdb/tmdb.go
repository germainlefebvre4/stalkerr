package tmdb

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/glefebvre/stalkeer/internal/circuitbreaker"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/retry"
)

const defaultTimeout = 30 * time.Second

// ErrRateLimited is returned (possibly wrapped) when TMDB keeps answering 429
// after the client's retries are exhausted. Callers match it with errors.Is
// instead of comparing message strings.
var ErrRateLimited = errors.New("TMDB API rate limit exceeded")

// baseURL is a var so tests can override it with an httptest server address.
var baseURL = "https://api.themoviedb.org/3"

// SetBaseURL overrides the TMDB API base URL. Intended for use in tests only.
func SetBaseURL(url string) {
	baseURL = url
}

// Client handles TMDB API interactions
type Client struct {
	apiKey          string
	language        string
	httpClient      *http.Client
	logger          *logger.Logger
	circuitBrk      *circuitbreaker.CircuitBreaker
	requestInterval time.Duration     // minimum gap between HTTP requests; 0 = no limiting
	lastRequestAt   time.Time         // slot reserved by the latest HTTP request
	rateMu          sync.Mutex        // protects lastRequestAt
	backgroundGate  chan struct{}     // held by the one background request queuing for a slot
	cache           map[string][]byte // URL → raw JSON response (scoped to client lifetime)
	cacheMu         sync.RWMutex      // protects cache
}

// Config holds TMDB client configuration
type Config struct {
	APIKey            string
	Language          string // e.g., "en-US", "fr-FR,fr;q=0.9,en-US;q=0.5,en;q=0.5"
	Timeout           time.Duration
	RequestsPerSecond float64 // max outbound requests per second; 0 = no limit (default: 4.0)
}

// MovieResult represents a movie search result from TMDB
type MovieResult struct {
	ID            int     `json:"id"`
	Title         string  `json:"title"`
	OriginalTitle string  `json:"original_title"`
	ReleaseDate   string  `json:"release_date"` // YYYY-MM-DD
	PosterPath    *string `json:"poster_path"`
	BackdropPath  *string `json:"backdrop_path"`
	Overview      string  `json:"overview"`
	VoteAverage   float64 `json:"vote_average"`
	Popularity    float64 `json:"popularity"`
	GenreIDs      []int   `json:"genre_ids"`
}

// TVShowResult represents a TV show search result from TMDB
type TVShowResult struct {
	ID           int     `json:"id"`
	Name         string  `json:"name"`
	OriginalName string  `json:"original_name"`
	FirstAirDate string  `json:"first_air_date"` // YYYY-MM-DD
	PosterPath   *string `json:"poster_path"`
	BackdropPath *string `json:"backdrop_path"`
	Overview     string  `json:"overview"`
	VoteAverage  float64 `json:"vote_average"`
	Popularity   float64 `json:"popularity"`
	GenreIDs     []int   `json:"genre_ids"`
}

// MovieSearchResponse represents the TMDB movie search API response
type MovieSearchResponse struct {
	Page         int           `json:"page"`
	Results      []MovieResult `json:"results"`
	TotalPages   int           `json:"total_pages"`
	TotalResults int           `json:"total_results"`
}

// TVShowSearchResponse represents the TMDB TV show search API response
type TVShowSearchResponse struct {
	Page         int            `json:"page"`
	Results      []TVShowResult `json:"results"`
	TotalPages   int            `json:"total_pages"`
	TotalResults int            `json:"total_results"`
}

// MovieDetails represents detailed movie information
type MovieDetails struct {
	ID            int     `json:"id"`
	Title         string  `json:"title"`
	OriginalTitle string  `json:"original_title"`
	ReleaseDate   string  `json:"release_date"`
	PosterPath    *string `json:"poster_path"`
	BackdropPath  *string `json:"backdrop_path"`
	Overview      string  `json:"overview"`
	VoteAverage   float64 `json:"vote_average"`
	VoteCount     int     `json:"vote_count"`
	Popularity    float64 `json:"popularity"`
	Runtime       *int    `json:"runtime"`
	Genres        []Genre `json:"genres"`
}

// TVShowDetails represents detailed TV show information
type TVShowDetails struct {
	ID           int     `json:"id"`
	Name         string  `json:"name"`
	OriginalName string  `json:"original_name"`
	FirstAirDate string  `json:"first_air_date"`
	PosterPath   *string `json:"poster_path"`
	BackdropPath *string `json:"backdrop_path"`
	Overview     string  `json:"overview"`
	VoteAverage  float64 `json:"vote_average"`
	VoteCount    int     `json:"vote_count"`
	Popularity   float64 `json:"popularity"`
	Genres       []Genre `json:"genres"`
}

// UserScorePercent converts TMDB's vote_average (0-10) and vote_count to an
// integer percentage (0-100), rounded to the nearest unit. ok is false when
// there are no votes, since a title nobody has rated has no meaningful score
// (reporting 0% would read as "universally disliked").
func UserScorePercent(voteAverage float64, voteCount int) (score int, ok bool) {
	if voteCount <= 0 {
		return 0, false
	}
	return int(math.Round(voteAverage * 10)), true
}

// Genre represents a TMDB genre
type Genre struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

// ExternalIDs represents external IDs for a movie or TV show
type ExternalIDs struct {
	IMDBID      *string `json:"imdb_id"`
	TVDBID      *int    `json:"tvdb_id"`
	FacebookID  *string `json:"facebook_id"`
	InstagramID *string `json:"instagram_id"`
	TwitterID   *string `json:"twitter_id"`
}

// NewClient creates a new TMDB API client
func NewClient(cfg Config) *Client {
	if cfg.Timeout == 0 {
		cfg.Timeout = defaultTimeout
	}
	if cfg.Language == "" {
		cfg.Language = "en-US"
	}

	cb := circuitbreaker.New(circuitbreaker.Config{
		MaxFailures: 5,
		Timeout:     60 * time.Second,
	})

	var requestInterval time.Duration
	if cfg.RequestsPerSecond > 0 {
		requestInterval = time.Duration(float64(time.Second) / cfg.RequestsPerSecond)
	}

	return &Client{
		apiKey:   cfg.APIKey,
		language: cfg.Language,
		httpClient: &http.Client{
			Timeout: cfg.Timeout,
		},
		logger:          logger.AppLogger(),
		circuitBrk:      cb,
		requestInterval: requestInterval,
		cache:           make(map[string][]byte),
		backgroundGate:  make(chan struct{}, 1),
	}
}

// SearchMovie searches for movies by title and optional year
func (c *Client) SearchMovie(title string, year *int) (*MovieResult, error) {
	params := url.Values{}
	params.Set("query", title)
	if year != nil && *year > 0 {
		params.Set("year", fmt.Sprintf("%d", *year))
	}

	var response MovieSearchResponse
	if err := c.makeRequest("/search/movie", params, &response); err != nil {
		return nil, err
	}

	if len(response.Results) == 0 {
		return nil, fmt.Errorf("no results found for movie: %s", title)
	}

	// Return the first (most relevant) result
	return &response.Results[0], nil
}

// SearchTVShow searches for TV shows by title
func (c *Client) SearchTVShow(title string) (*TVShowResult, error) {
	params := url.Values{}
	params.Set("query", title)

	var response TVShowSearchResponse
	if err := c.makeRequest("/search/tv", params, &response); err != nil {
		return nil, err
	}

	if len(response.Results) == 0 {
		return nil, fmt.Errorf("no results found for TV show: %s", title)
	}

	// Return the first (most relevant) result
	return &response.Results[0], nil
}

// SearchMovies searches for movies by title and optional year, returning all results
func (c *Client) SearchMovies(title string, year *int) ([]MovieResult, error) {
	params := url.Values{}
	params.Set("query", title)
	if year != nil && *year > 0 {
		params.Set("year", fmt.Sprintf("%d", *year))
	}

	var response MovieSearchResponse
	if err := c.makeRequest("/search/movie", params, &response); err != nil {
		return nil, err
	}

	return response.Results, nil
}

// SearchTVShows searches for TV shows by title, returning all results
func (c *Client) SearchTVShows(title string) ([]TVShowResult, error) {
	params := url.Values{}
	params.Set("query", title)

	var response TVShowSearchResponse
	if err := c.makeRequest("/search/tv", params, &response); err != nil {
		return nil, err
	}

	return response.Results, nil
}

// GetMovieDetails retrieves detailed information for a specific movie
func (c *Client) GetMovieDetails(movieID int) (*MovieDetails, error) {
	var details MovieDetails
	endpoint := fmt.Sprintf("/movie/%d", movieID)
	if err := c.makeRequest(endpoint, url.Values{}, &details); err != nil {
		return nil, err
	}
	return &details, nil
}

// GetTVShowDetails retrieves detailed information for a specific TV show
func (c *Client) GetTVShowDetails(tvShowID int) (*TVShowDetails, error) {
	var details TVShowDetails
	endpoint := fmt.Sprintf("/tv/%d", tvShowID)
	if err := c.makeRequest(endpoint, url.Values{}, &details); err != nil {
		return nil, err
	}
	return &details, nil
}

// FindTVShowByTVDBID returns the TV show TMDB knows under a TVDB identifier,
// or nil when it knows none. It is a background lookup: a list asks for many at
// once, so they queue without holding up searches, and ctx abandons one that is
// still queued.
func (c *Client) FindTVShowByTVDBID(ctx context.Context, tvdbID int) (*TVShowResult, error) {
	params := url.Values{}
	params.Set("external_source", "tvdb_id")

	var response struct {
		TVResults []TVShowResult `json:"tv_results"`
	}
	wait := func() error { return c.waitForBackgroundSlot(ctx) }
	if err := c.request(fmt.Sprintf("/find/%d", tvdbID), params, &response, wait); err != nil {
		return nil, err
	}

	if len(response.TVResults) == 0 {
		return nil, nil
	}
	return &response.TVResults[0], nil
}

// GetMovieExternalIDs retrieves external IDs for a specific movie
func (c *Client) GetMovieExternalIDs(movieID int) (*ExternalIDs, error) {
	var externalIDs ExternalIDs
	endpoint := fmt.Sprintf("/movie/%d/external_ids", movieID)
	if err := c.makeRequest(endpoint, url.Values{}, &externalIDs); err != nil {
		return nil, err
	}
	return &externalIDs, nil
}

// GetTVShowExternalIDs retrieves external IDs for a specific TV show
func (c *Client) GetTVShowExternalIDs(tvShowID int) (*ExternalIDs, error) {
	var externalIDs ExternalIDs
	endpoint := fmt.Sprintf("/tv/%d/external_ids", tvShowID)
	if err := c.makeRequest(endpoint, url.Values{}, &externalIDs); err != nil {
		return nil, err
	}
	return &externalIDs, nil
}

// StatusError wraps a non-2xx HTTP response so callers can distinguish an
// authorization failure (401) from other reachability failures without
// parsing message strings. StatusCode() satisfies the structural
// `interface{ StatusCode() int }` the aggregation endpoint's classifier
// checks for, without that package needing to import tmdb.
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

// CircuitBreakerStatus reports the TMDB client's circuit breaker current
// state and failure count.
type CircuitBreakerStatus struct {
	State    circuitbreaker.State
	Failures uint
}

// CircuitBreakerStatus returns the current state and failure count of the
// client's circuit breaker, for exposition (e.g. Prometheus metrics).
func (c *Client) CircuitBreakerStatus() CircuitBreakerStatus {
	return CircuitBreakerStatus{
		State:    c.circuitBrk.State(),
		Failures: c.circuitBrk.Failures(),
	}
}

// SystemStatus performs a lightweight reachability check against TMDB by
// requesting the configuration endpoint, which validates the API key without
// consuming search quota. Unlike makeRequest, it bypasses the client's cache,
// rate limiter, circuit breaker, and retry: a diagnostic check must reflect
// live connectivity under the caller's ctx deadline, not a cached or retried
// result.
func (c *Client) SystemStatus(ctx context.Context) error {
	requestURL := fmt.Sprintf("%s/configuration?api_key=%s", baseURL, c.apiKey)

	req, err := http.NewRequestWithContext(ctx, "GET", requestURL, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return withoutQuery(err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return &StatusError{Code: resp.StatusCode, Body: string(body)}
	}

	return nil
}

// waitForSlot blocks until this request may start, keeping requestInterval
// between requests. The slot is reserved under the lock and slept for outside
// it, so concurrent callers queue one interval apart.
func (c *Client) waitForSlot() {
	if c.requestInterval <= 0 {
		return
	}

	c.rateMu.Lock()
	slot := time.Now()
	if next := c.lastRequestAt.Add(c.requestInterval); next.After(slot) {
		slot = next
	}
	c.lastRequestAt = slot
	c.rateMu.Unlock()

	time.Sleep(time.Until(slot))
}

// waitForBackgroundSlot is waitForSlot for requests nobody is waiting on at a
// keyboard. Only one of them queues for a slot at a time, so any other request
// waits behind one at most; a cancelled one leaves without reaching TMDB.
func (c *Client) waitForBackgroundSlot(ctx context.Context) error {
	select {
	case c.backgroundGate <- struct{}{}:
	case <-ctx.Done():
		return ctx.Err()
	}
	defer func() { <-c.backgroundGate }()

	if err := ctx.Err(); err != nil {
		return err
	}
	c.waitForSlot()
	return ctx.Err()
}

// cached decodes the stored answer for requestURL into result, if there is one.
func (c *Client) cached(requestURL string, result interface{}) (bool, error) {
	c.cacheMu.RLock()
	body, ok := c.cache[requestURL]
	c.cacheMu.RUnlock()
	if !ok {
		return false, nil
	}
	return true, json.Unmarshal(body, result)
}

// withoutQuery drops the query, which holds the API key, from the URL a
// transport error quotes, so that the error can be logged.
func withoutQuery(err error) error {
	var urlErr *url.Error
	if !errors.As(err, &urlErr) {
		return err
	}
	bare, _, _ := strings.Cut(urlErr.URL, "?")
	return &url.Error{Op: urlErr.Op, URL: bare, Err: urlErr.Err}
}

// makeRequest performs an HTTP request to the TMDB API with caching, rate limiting,
// circuit breaker, and retry.
func (c *Client) makeRequest(endpoint string, params url.Values, result interface{}) error {
	return c.request(endpoint, params, result, func() error {
		c.waitForSlot()
		return nil
	})
}

// request is makeRequest with the caller's way of waiting for its turn.
func (c *Client) request(endpoint string, params url.Values, result interface{}, wait func() error) error {
	// Add API key and language to parameters
	params.Set("api_key", c.apiKey)
	params.Set("language", c.language)

	requestURL := fmt.Sprintf("%s%s?%s", baseURL, endpoint, params.Encode())

	// Check cache first — no HTTP call, no rate-limit slot consumed on hit.
	if hit, err := c.cached(requestURL, result); hit {
		return err
	}

	if err := wait(); err != nil {
		return err
	}
	// The same request may have been answered while this one waited.
	if hit, err := c.cached(requestURL, result); hit {
		return err
	}

	ctx := context.Background()
	retryCfg := retry.Config{
		MaxAttempts:       3,
		InitialBackoff:    1 * time.Second,
		MaxBackoff:        10 * time.Second,
		BackoffMultiplier: 2.0,
		JitterFraction:    0.1,
	}

	// rawBody is captured by the closure on success for caching after retry.Do.
	var rawBody []byte

	operation := func() error {
		// Execute through circuit breaker
		return c.circuitBrk.Execute(func() error {
			req, err := http.NewRequest("GET", requestURL, nil)
			if err != nil {
				return err
			}

			req.Header.Set("Accept-Language", c.language)
			req.Header.Set("Accept", "application/json")

			resp, err := c.httpClient.Do(req)
			if err != nil {
				return withoutQuery(err)
			}
			defer resp.Body.Close()

			if resp.StatusCode == 429 {
				// Honour the Retry-After header before returning the retryable error.
				// Supports both seconds ("30") and HTTP-date formats.
				if h := resp.Header.Get("Retry-After"); h != "" {
					var wait time.Duration
					if secs, err := strconv.Atoi(h); err == nil {
						wait = time.Duration(secs) * time.Second
					} else if t, err := http.ParseTime(h); err == nil {
						wait = time.Until(t)
					}
					if wait > 0 {
						time.Sleep(wait)
					}
				}
				return ErrRateLimited
			}

			if resp.StatusCode < 200 || resp.StatusCode >= 300 {
				body, _ := io.ReadAll(resp.Body)
				return fmt.Errorf("TMDB API error (status %d): %s", resp.StatusCode, string(body))
			}

			body, err := io.ReadAll(resp.Body)
			if err != nil {
				return err
			}

			if err := json.Unmarshal(body, result); err != nil {
				return fmt.Errorf("failed to unmarshal response: %w", err)
			}

			rawBody = body
			return nil
		})
	}

	// Define retryable errors
	isRetryable := func(err error) bool {
		if err == nil {
			return false
		}
		return strings.Contains(err.Error(), "rate limit") ||
			strings.Contains(err.Error(), "timeout") ||
			strings.Contains(err.Error(), "temporary")
	}

	err := retry.Do(ctx, retryCfg, operation, isRetryable)
	if err != nil {
		c.logger.WithFields(map[string]interface{}{
			"endpoint": endpoint,
			"error":    err,
		}).Warn("TMDB API request failed after retries")
		return err
	}

	// Cache the successful response for the lifetime of this client.
	if rawBody != nil {
		c.cacheMu.Lock()
		c.cache[requestURL] = rawBody
		c.cacheMu.Unlock()
	}

	return nil
}

// ExtractYear extracts year from TMDB date string (YYYY-MM-DD)
func ExtractYear(dateStr string) int {
	if dateStr == "" {
		return 0
	}
	parts := strings.Split(dateStr, "-")
	if len(parts) == 0 {
		return 0
	}
	var year int
	fmt.Sscanf(parts[0], "%d", &year)
	return year
}

// FormatGenres converts genre slice to comma-separated string
func FormatGenres(genres []Genre) string {
	if len(genres) == 0 {
		return ""
	}
	names := make([]string, len(genres))
	for i, g := range genres {
		names[i] = g.Name
	}
	return strings.Join(names, ", ")
}
