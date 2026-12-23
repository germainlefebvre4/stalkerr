// Package mdblist is a minimal client for the MDBList API
// (https://mdblist.com), used only to read the Rotten Tomatoes Tomatometer
// and Popcornmeter and the IMDb score of a movie or TV show looked up by TMDB id.
//
// Design constraints (see the add-track-ratings-panel change):
//   - the API key travels in the "apikey" query parameter, so no error or log
//     line may ever contain a request URL; errors are built from an outcome
//     kind and an HTTP status only;
//   - there is no retry loop; a 429 sets a package-level backoff that
//     short-circuits later calls until its Retry-After delay has elapsed;
//   - only the "tomatoes", "popcorn" and "imdb" rating entries are read, and
//     a null value is treated as absent.
package mdblist

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/glefebvre/stalkeer/internal/logger"
)

const (
	// DefaultTimeout bounds a single MDBList request so a slow upstream cannot
	// hold a ratings request open.
	DefaultTimeout = 5 * time.Second

	// defaultRetryAfter is used when a 429 carries no usable Retry-After.
	defaultRetryAfter = 60 * time.Second
	// maxRetryAfter caps an upstream-provided delay so a bogus header cannot
	// disable the feature for good.
	maxRetryAfter = 24 * time.Hour

	// maxBodyBytes bounds how much of a response is read.
	maxBodyBytes = 1 << 20

	sourceTomatoes = "tomatoes"
	sourcePopcorn  = "popcorn"
	sourceIMDb     = "imdb"
)

// baseURL is a var so tests can point the client at an httptest server.
var baseURL = "https://api.mdblist.com"

// SetBaseURL overrides the MDBList API base URL. Intended for tests only.
func SetBaseURL(u string) { baseURL = u }

// Kind classifies the outcome of an MDBList call.
type Kind string

const (
	// KindOK means the call succeeded (it is never carried by an *Error).
	KindOK Kind = "ok"
	// KindNotFound means MDBList answered that the title is unknown.
	KindNotFound Kind = "not_found"
	// KindUnauthorized means MDBList rejected the API key.
	KindUnauthorized Kind = "unauthorized"
	// KindRateLimited means MDBList answered 429, or a previous 429 is still
	// in force and no request was sent.
	KindRateLimited Kind = "rate_limited"
	// KindUnavailable covers timeouts, network failures, 5xx and any other
	// unexpected answer. It is transient and must not be cached as "no data".
	KindUnavailable Kind = "unavailable"
)

// Error is the only error type returned by the client. Its message is built
// from the Kind and the HTTP status only, so it can never leak the API key.
type Error struct {
	Kind       Kind
	StatusCode int           // 0 when no HTTP response was received
	RetryAfter time.Duration // set for KindRateLimited
}

func (e *Error) Error() string {
	if e.StatusCode != 0 {
		return fmt.Sprintf("mdblist: %s (status %d)", e.Kind, e.StatusCode)
	}
	return fmt.Sprintf("mdblist: %s", e.Kind)
}

// KindOf returns the Kind of an error returned by this package, or
// KindUnavailable for any other non-nil error.
func KindOf(err error) Kind {
	if err == nil {
		return KindOK
	}
	var e *Error
	if errors.As(err, &e) {
		return e.Kind
	}
	return KindUnavailable
}

// Score is one rating: an integer percentage and, when known, its vote count.
type Score struct {
	Percent int
	Votes   *int
}

// Ratings holds the Rotten Tomatoes and IMDb data of a title. A nil score means the
// source has no value for the title.
type Ratings struct {
	Tomatometer  *Score
	Popcornmeter *Score
	// IMDb is the IMDb user rating as a percentage (7.3/10 is 73).
	IMDb *Score
	// Path is the Rotten Tomatoes page as a relative path such as "/tv/mobland",
	// or empty when MDBList gave none or gave something that is not a safe
	// relative path.
	Path string
}

// HasData reports whether at least one Rotten Tomatoes score is present.
func (r *Ratings) HasData() bool {
	return r != nil && (r.Tomatometer != nil || r.Popcornmeter != nil)
}

// Client queries MDBList with one API key. It is cheap to build, so callers
// create one per request from the current effective setting.
type Client struct {
	apiKey     string
	httpClient *http.Client
}

// NewClient returns a client using apiKey and DefaultTimeout.
func NewClient(apiKey string) *Client {
	return &Client{apiKey: apiKey, httpClient: &http.Client{Timeout: DefaultTimeout}}
}

// GetMovieRatings returns the Rotten Tomatoes ratings of a movie by TMDB id.
func (c *Client) GetMovieRatings(tmdbID int) (*Ratings, error) {
	return c.get("movie", tmdbID)
}

// GetShowRatings returns the Rotten Tomatoes ratings of a TV show by TMDB id.
func (c *Client) GetShowRatings(tmdbID int) (*Ratings, error) {
	return c.get("show", tmdbID)
}

// --- rate-limit backoff -----------------------------------------------------

var (
	backoffMu    sync.Mutex
	backoffUntil time.Time
	now          = time.Now
)

// ResetBackoff clears the rate-limit backoff. Intended for tests only.
func ResetBackoff() {
	backoffMu.Lock()
	backoffUntil = time.Time{}
	backoffMu.Unlock()
}

func remainingBackoff() time.Duration {
	backoffMu.Lock()
	defer backoffMu.Unlock()
	if d := backoffUntil.Sub(now()); d > 0 {
		return d
	}
	return 0
}

func startBackoff(d time.Duration) {
	backoffMu.Lock()
	defer backoffMu.Unlock()
	if until := now().Add(d); until.After(backoffUntil) {
		backoffUntil = until
	}
}

func parseRetryAfter(h string) time.Duration {
	h = strings.TrimSpace(h)
	d := defaultRetryAfter
	if secs, err := strconv.Atoi(h); err == nil {
		d = time.Duration(secs) * time.Second
	} else if t, err := http.ParseTime(h); err == nil {
		d = t.Sub(now())
	}
	if d <= 0 {
		d = defaultRetryAfter
	}
	if d > maxRetryAfter {
		d = maxRetryAfter
	}
	return d
}

// --- request ----------------------------------------------------------------

// responseBody keeps each ratings[] element raw: the array mixes many sources
// whose fields do not share one type (for example "url" is a string for
// Rotten Tomatoes but an integer for IMDb), so only the entries we use are
// decoded, and a malformed entry never invalidates the others.
type responseBody struct {
	Ratings []json.RawMessage `json:"ratings"`
}

// ratingEntry mirrors one element of MDBList's ratings[]. Sources without
// data stay in the array with null value/score. URL is decoded leniently
// because its type varies between sources.
type ratingEntry struct {
	Source string          `json:"source"`
	Value  *float64        `json:"value"`
	Score  *float64        `json:"score"`
	Votes  *float64        `json:"votes"`
	URL    json.RawMessage `json:"url"`
}

// urlString returns the entry's url when it is a JSON string.
func (e ratingEntry) urlString() *string {
	var s string
	if len(e.URL) == 0 || json.Unmarshal(e.URL, &s) != nil {
		return nil
	}
	return &s
}

func (c *Client) get(mediaType string, tmdbID int) (*Ratings, error) {
	if wait := remainingBackoff(); wait > 0 {
		return nil, &Error{Kind: KindRateLimited, RetryAfter: wait}
	}

	// The key is only ever placed in this URL, which is never logged or
	// included in an error.
	q := url.Values{}
	q.Set("apikey", c.apiKey)
	endpoint := fmt.Sprintf("%s/tmdb/%s/%d?%s", strings.TrimRight(baseURL, "/"), mediaType, tmdbID, q.Encode())

	ctx, cancel := context.WithTimeout(context.Background(), c.httpClient.Timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, c.fail(mediaType, tmdbID, &Error{Kind: KindUnavailable})
	}
	req.Header.Set("Accept", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		// err is a *url.Error that embeds the full URL (and so the key):
		// deliberately dropped.
		return nil, c.fail(mediaType, tmdbID, &Error{Kind: KindUnavailable})
	}
	defer resp.Body.Close()

	switch {
	case resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden:
		return nil, c.fail(mediaType, tmdbID, &Error{Kind: KindUnauthorized, StatusCode: resp.StatusCode})
	case resp.StatusCode == http.StatusNotFound:
		return nil, c.fail(mediaType, tmdbID, &Error{Kind: KindNotFound, StatusCode: resp.StatusCode})
	case resp.StatusCode == http.StatusTooManyRequests:
		wait := parseRetryAfter(resp.Header.Get("Retry-After"))
		startBackoff(wait)
		return nil, c.fail(mediaType, tmdbID, &Error{Kind: KindRateLimited, StatusCode: resp.StatusCode, RetryAfter: wait})
	case resp.StatusCode < 200 || resp.StatusCode >= 300:
		return nil, c.fail(mediaType, tmdbID, &Error{Kind: KindUnavailable, StatusCode: resp.StatusCode})
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBodyBytes))
	if err != nil {
		return nil, c.fail(mediaType, tmdbID, &Error{Kind: KindUnavailable, StatusCode: resp.StatusCode})
	}
	var parsed responseBody
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, c.fail(mediaType, tmdbID, &Error{Kind: KindUnavailable, StatusCode: resp.StatusCode})
	}
	return extractRatings(parsed.Ratings), nil
}

// fail logs an outcome without any request detail and returns the error.
func (c *Client) fail(mediaType string, tmdbID int, e *Error) error {
	fields := map[string]interface{}{
		"media_type": mediaType,
		"tmdb_id":    tmdbID,
		"outcome":    string(e.Kind),
	}
	if e.StatusCode != 0 {
		fields["status"] = e.StatusCode
	}
	switch e.Kind {
	case KindUnauthorized:
		logger.AppLogger().WithFields(fields).Warn("MDBList rejected the configured API key")
	case KindRateLimited:
		fields["retry_after_seconds"] = int(e.RetryAfter.Seconds())
		logger.AppLogger().WithFields(fields).Warn("MDBList rate limit reached, pausing requests")
	case KindUnavailable:
		logger.AppLogger().WithFields(fields).Debug("MDBList request failed")
	}
	return e
}

func extractRatings(raw []json.RawMessage) *Ratings {
	out := &Ratings{}
	for _, r := range raw {
		var head struct {
			Source string `json:"source"`
		}
		if json.Unmarshal(r, &head) != nil || (head.Source != sourceTomatoes && head.Source != sourcePopcorn && head.Source != sourceIMDb) {
			continue
		}
		var e ratingEntry
		if json.Unmarshal(r, &e) != nil {
			continue // malformed entry: treated as absent
		}
		switch e.Source {
		case sourceIMDb:
			// IMDb's native value is out of 10, unlike the two meters.
			if e.Score == nil && e.Value != nil {
				percent := *e.Value * 10
				e.Score = &percent
			}
			out.IMDb = toScore(e)
		case sourceTomatoes:
			out.Tomatometer = toScore(e)
			if p, ok := SafeRelativePath(e.urlString()); ok && out.Path == "" {
				out.Path = p
			}
		case sourcePopcorn:
			out.Popcornmeter = toScore(e)
			// The Rotten Tomatoes page is shared by both meters; prefer the
			// tomatoes URL but fall back to the popcorn one.
			if p, ok := SafeRelativePath(e.urlString()); ok && out.Path == "" {
				out.Path = p
			}
		}
	}
	return out
}

// toScore returns nil when the entry has no usable value. "score" is MDBList's
// 0-100 normalisation; "value" is the source's native value, which is also a
// percentage for Rotten Tomatoes, so it is the fallback.
func toScore(e ratingEntry) *Score {
	v := e.Score
	if v == nil {
		v = e.Value
	}
	if v == nil || *v < 0 || *v > 100 {
		return nil
	}
	s := &Score{Percent: int(*v + 0.5)}
	if e.Votes != nil && *e.Votes >= 0 {
		votes := int(*e.Votes)
		s.Votes = &votes
	}
	return s
}

// SafeRelativePath returns the value when it is a relative path starting with
// exactly one "/" (for example "/tv/mobland"). Absolute URLs, protocol-relative
// "//host" values, backslashes, control characters and empty values are
// rejected, so an upstream value can never redirect the link to another host.
func SafeRelativePath(raw *string) (string, bool) {
	if raw == nil {
		return "", false
	}
	p := strings.TrimSpace(*raw)
	if len(p) < 2 || p[0] != '/' || p[1] == '/' || p[1] == '\\' {
		return "", false
	}
	for _, r := range p {
		if r < 0x20 || r == 0x7f || r == '\\' || r == ' ' {
			return "", false
		}
	}
	return p, true
}
