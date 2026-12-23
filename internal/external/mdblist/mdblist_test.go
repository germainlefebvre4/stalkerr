package mdblist

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/logger"
)

const testKey = "SECRET-mdblist-key-123"

// mobLandBody follows the shape MDBList returned for /tmdb/show/247718:
// sources without data stay in ratings[] with null values, and the Rotten
// Tomatoes url is a relative path.
const mobLandBody = `{
  "title": "MobLand",
  "type": "show",
  "ids": {"tmdb": 247718},
  "ratings": [
    {"source": "imdb", "value": 8.3, "score": 83, "votes": 91000, "url": 64},
    {"source": "metacriticuser", "value": 8.0, "score": 80.0, "votes": 6683, "url": null},
    {"source": "tmdb", "value": 86, "score": 86, "votes": 1386, "url": null},
    {"source": "tomatoes", "value": 84, "score": 84, "votes": 68, "url": "/tv/mobland", "fresh": 1},
    {"source": "popcorn", "value": 76, "score": 76, "votes": 1000, "url": null},
    {"source": "metacritic", "value": null, "score": null, "votes": null, "url": null}
  ]
}`

func setup(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	orig := baseURL
	SetBaseURL(srv.URL)
	t.Cleanup(func() { SetBaseURL(orig) })
	ResetBackoff()
	t.Cleanup(ResetBackoff)
	return NewClient(testKey)
}

func TestGetShowRatings_ParsesRealShape(t *testing.T) {
	var gotPath, gotKey string
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		gotKey = r.URL.Query().Get("apikey")
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(mobLandBody))
	})

	got, err := c.GetShowRatings(247718)
	if err != nil {
		t.Fatalf("GetShowRatings: %v", err)
	}
	if gotPath != "/tmdb/show/247718" {
		t.Errorf("path = %q, want /tmdb/show/247718", gotPath)
	}
	if gotKey != testKey {
		t.Errorf("apikey query param = %q, want the configured key", gotKey)
	}
	if got.Tomatometer == nil || got.Tomatometer.Percent != 84 || got.Tomatometer.Votes == nil || *got.Tomatometer.Votes != 68 {
		t.Errorf("tomatometer = %+v, want 84%% / 68 votes", got.Tomatometer)
	}
	if got.Popcornmeter == nil || got.Popcornmeter.Percent != 76 || got.Popcornmeter.Votes == nil || *got.Popcornmeter.Votes != 1000 {
		t.Errorf("popcornmeter = %+v, want 76%% / 1000 votes", got.Popcornmeter)
	}
	if got.Path != "/tv/mobland" {
		t.Errorf("path = %q, want /tv/mobland", got.Path)
	}
	if !got.HasData() {
		t.Error("HasData() = false, want true")
	}
}

// Captured from the live API: "url" is an integer for imdb and a string for
// Rotten Tomatoes; one bad entry must not discard the others.
func TestTolerantDecoding_MixedFieldTypesAndMalformedEntries(t *testing.T) {
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"ratings":[
			{"source":"imdb","value":8.6,"score":86,"votes":1762025,"url":64},
			{"source":"tomatoes","value":73,"score":73,"votes":374,"url":"/m/interstellar_2014","fresh":1},
			{"source":"popcorn","value":"oops","score":87,"votes":100000,"url":"/m/interstellar_2014"},
			{"source":"popcorn","value":87,"score":87,"votes":100000,"url":"/m/interstellar_2014"},
			"not an object"]}`))
	})
	got, err := c.GetMovieRatings(157336)
	if err != nil {
		t.Fatalf("GetMovieRatings: %v", err)
	}
	if got.Tomatometer == nil || got.Tomatometer.Percent != 73 || *got.Tomatometer.Votes != 374 {
		t.Errorf("tomatometer = %+v, want 73%% / 374", got.Tomatometer)
	}
	if got.Popcornmeter == nil || got.Popcornmeter.Percent != 87 || *got.Popcornmeter.Votes != 100000 {
		t.Errorf("popcornmeter = %+v, want 87%% / 100000 (the later valid entry)", got.Popcornmeter)
	}
	if got.Path != "/m/interstellar_2014" {
		t.Errorf("path = %q, want the movie path", got.Path)
	}
}

func TestGetMovieRatings_UsesMovieEndpoint(t *testing.T) {
	var gotPath string
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		w.Write([]byte(`{"ratings":[{"source":"tomatoes","score":91,"value":91,"votes":300,"url":"/m/the_matrix"}]}`))
	})

	got, err := c.GetMovieRatings(603)
	if err != nil {
		t.Fatalf("GetMovieRatings: %v", err)
	}
	if gotPath != "/tmdb/movie/603" {
		t.Errorf("path = %q, want /tmdb/movie/603", gotPath)
	}
	if got.Tomatometer == nil || got.Tomatometer.Percent != 91 {
		t.Errorf("tomatometer = %+v, want 91%%", got.Tomatometer)
	}
	if got.Popcornmeter != nil {
		t.Errorf("popcornmeter = %+v, want nil when the entry is absent", got.Popcornmeter)
	}
}

func TestNullValuesAreAbsent(t *testing.T) {
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"ratings":[
			{"source":"tomatoes","value":null,"score":null,"votes":null,"url":null},
			{"source":"popcorn","value":55,"score":55,"votes":null,"url":null}]}`))
	})

	got, err := c.GetShowRatings(1)
	if err != nil {
		t.Fatalf("GetShowRatings: %v", err)
	}
	if got.Tomatometer != nil {
		t.Errorf("tomatometer = %+v, want nil for a null value", got.Tomatometer)
	}
	if got.Popcornmeter == nil || got.Popcornmeter.Percent != 55 || got.Popcornmeter.Votes != nil {
		t.Errorf("popcornmeter = %+v, want 55%% with unknown votes", got.Popcornmeter)
	}
	if got.Path != "" {
		t.Errorf("path = %q, want empty with no url", got.Path)
	}
}

func TestEmptyRatingsIsOKWithNoData(t *testing.T) {
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"ratings":[]}`))
	})
	got, err := c.GetShowRatings(1)
	if err != nil {
		t.Fatalf("GetShowRatings: %v", err)
	}
	if got.HasData() {
		t.Errorf("HasData() = true for empty ratings: %+v", got)
	}
}

func TestOutOfRangeScoreIsAbsent(t *testing.T) {
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"ratings":[{"source":"tomatoes","score":250},{"source":"popcorn","score":-3}]}`))
	})
	got, err := c.GetShowRatings(1)
	if err != nil {
		t.Fatalf("GetShowRatings: %v", err)
	}
	if got.HasData() {
		t.Errorf("out-of-range scores must be dropped, got %+v", got)
	}
}

func TestOutcomeClassification(t *testing.T) {
	tests := []struct {
		name     string
		status   int
		header   map[string]string
		wantKind Kind
	}{
		{"401 unauthorized", 401, nil, KindUnauthorized},
		{"403 unauthorized", 403, nil, KindUnauthorized},
		{"404 not found", 404, nil, KindNotFound},
		{"429 rate limited", 429, map[string]string{"Retry-After": "120"}, KindRateLimited},
		{"500 unavailable", 500, nil, KindUnavailable},
		{"503 unavailable", 503, nil, KindUnavailable},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c := setup(t, func(w http.ResponseWriter, r *http.Request) {
				for k, v := range tt.header {
					w.Header().Set(k, v)
				}
				w.WriteHeader(tt.status)
			})
			got, err := c.GetShowRatings(1)
			if err == nil || got != nil {
				t.Fatalf("expected an error and no ratings, got %+v / %v", got, err)
			}
			if k := KindOf(err); k != tt.wantKind {
				t.Errorf("kind = %q, want %q", k, tt.wantKind)
			}
		})
	}
}

func TestMalformedBodyIsUnavailable(t *testing.T) {
	c := setup(t, func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(`<html>oops`)) })
	if _, err := c.GetShowRatings(1); KindOf(err) != KindUnavailable {
		t.Errorf("kind = %q, want unavailable", KindOf(err))
	}
}

func TestTimeoutIsUnavailable(t *testing.T) {
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(300 * time.Millisecond)
		w.Write([]byte(mobLandBody))
	})
	c.httpClient.Timeout = 50 * time.Millisecond

	if _, err := c.GetShowRatings(1); KindOf(err) != KindUnavailable {
		t.Errorf("kind = %q, want unavailable on timeout", KindOf(err))
	}
}

func TestRateLimitBackoffShortCircuitsUntilRetryAfterElapses(t *testing.T) {
	var hits int32
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&hits, 1)
		w.Header().Set("Retry-After", "30")
		w.WriteHeader(http.StatusTooManyRequests)
	})
	clock := time.Now()
	origNow := now
	now = func() time.Time { return clock }
	t.Cleanup(func() { now = origNow })

	_, err := c.GetShowRatings(1)
	var e *Error
	if KindOf(err) != KindRateLimited {
		t.Fatalf("first call kind = %q, want rate_limited", KindOf(err))
	}
	e = err.(*Error)
	if e.RetryAfter != 30*time.Second {
		t.Errorf("RetryAfter = %v, want 30s", e.RetryAfter)
	}
	if hits != 1 {
		t.Fatalf("hits after first call = %d, want 1", hits)
	}

	// Second call within the delay: no HTTP request at all.
	clock = clock.Add(10 * time.Second)
	if _, err := c.GetMovieRatings(2); KindOf(err) != KindRateLimited {
		t.Fatalf("second call kind = %q, want rate_limited", KindOf(err))
	}
	if hits != 1 {
		t.Errorf("hits after short-circuited call = %d, want still 1", hits)
	}

	// After the delay the upstream is called again.
	clock = clock.Add(25 * time.Second)
	c.GetShowRatings(1)
	if hits != 2 {
		t.Errorf("hits after the delay elapsed = %d, want 2", hits)
	}
}

func TestParseRetryAfter(t *testing.T) {
	clock := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	origNow := now
	now = func() time.Time { return clock }
	t.Cleanup(func() { now = origNow })

	tests := []struct {
		header string
		want   time.Duration
	}{
		{"45", 45 * time.Second},
		{clock.Add(90 * time.Second).UTC().Format(http.TimeFormat), 90 * time.Second},
		{"", defaultRetryAfter},
		{"soon", defaultRetryAfter},
		{"0", defaultRetryAfter},
		{"-5", defaultRetryAfter},
		{"999999999", maxRetryAfter},
	}
	for _, tt := range tests {
		if got := parseRetryAfter(tt.header); got != tt.want {
			t.Errorf("parseRetryAfter(%q) = %v, want %v", tt.header, got, tt.want)
		}
	}
}

func TestAPIKeyNeverLeaksInErrorsOrLogs(t *testing.T) {
	var logs bytes.Buffer
	prev := logger.AppLogger()
	logger.SetAppLogger(logger.New(logger.Config{Output: &logs, MinLevel: logger.LevelDebug}))
	t.Cleanup(func() { logger.SetAppLogger(prev) })

	cases := map[string]http.HandlerFunc{
		"unauthorized": func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(401) },
		"not found":    func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(404) },
		"rate limited": func(w http.ResponseWriter, r *http.Request) { w.Header().Set("Retry-After", "5"); w.WriteHeader(429) },
		"server error": func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(500) },
		"bad json":     func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("{")) },
		"timeout": func(w http.ResponseWriter, r *http.Request) {
			time.Sleep(200 * time.Millisecond)
		},
	}
	for name, h := range cases {
		t.Run(name, func(t *testing.T) {
			c := setup(t, h)
			c.httpClient.Timeout = 50 * time.Millisecond
			_, err := c.GetShowRatings(42)
			if err == nil {
				t.Fatal("expected an error")
			}
			if strings.Contains(err.Error(), testKey) || strings.Contains(err.Error(), "apikey") {
				t.Errorf("error leaks request details: %q", err.Error())
			}
		})
	}

	// A connection failure yields a *url.Error from net/http, which embeds the
	// full URL: it must not be surfaced.
	t.Run("connection refused", func(t *testing.T) {
		c := setup(t, func(w http.ResponseWriter, r *http.Request) {})
		SetBaseURL("http://127.0.0.1:1")
		_, err := c.GetShowRatings(42)
		if err == nil {
			t.Fatal("expected an error")
		}
		if strings.Contains(err.Error(), testKey) || strings.Contains(err.Error(), "127.0.0.1") {
			t.Errorf("error leaks request details: %q", err.Error())
		}
	})

	if logs.Len() == 0 {
		t.Fatal("expected some log output to inspect (warn/debug lines)")
	}
	if strings.Contains(logs.String(), testKey) || strings.Contains(logs.String(), "apikey") {
		t.Errorf("log output leaks the API key or request URL:\n%s", logs.String())
	}
}

func TestSafeRelativePath(t *testing.T) {
	str := func(s string) *string { return &s }
	tests := []struct {
		name   string
		in     *string
		want   string
		wantOK bool
	}{
		{"tv path", str("/tv/mobland"), "/tv/mobland", true},
		{"movie path", str("/m/the_matrix"), "/m/the_matrix", true},
		{"absolute https URL", str("https://evil.example/x"), "", false},
		{"absolute http URL", str("http://www.rottentomatoes.com/tv/x"), "", false},
		{"protocol-relative", str("//evil.example/x"), "", false},
		{"slash backslash", str("/\\evil.example"), "", false},
		{"javascript scheme", str("javascript:alert(1)"), "", false},
		{"relative without slash", str("tv/mobland"), "", false},
		{"bare slash", str("/"), "", false},
		{"empty", str(""), "", false},
		{"nil", nil, "", false},
		{"control character", str("/tv/mob\nland"), "", false},
		{"space", str("/tv/mob land"), "", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, ok := SafeRelativePath(tt.in)
			if ok != tt.wantOK || got != tt.want {
				t.Errorf("SafeRelativePath() = (%q, %v), want (%q, %v)", got, ok, tt.want, tt.wantOK)
			}
		})
	}
}

func TestUnsafePathFromUpstreamIsDroppedButScoreKept(t *testing.T) {
	c := setup(t, func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"ratings":[{"source":"tomatoes","score":84,"url":"//evil.example/tv/x"}]}`))
	})
	got, err := c.GetShowRatings(1)
	if err != nil {
		t.Fatalf("GetShowRatings: %v", err)
	}
	if got.Path != "" {
		t.Errorf("path = %q, want empty for a protocol-relative value", got.Path)
	}
	if got.Tomatometer == nil || got.Tomatometer.Percent != 84 {
		t.Errorf("score must survive an unsafe link, got %+v", got.Tomatometer)
	}
}

func TestKindOf(t *testing.T) {
	if KindOf(nil) != KindOK {
		t.Error("KindOf(nil) should be ok")
	}
	if KindOf(&Error{Kind: KindNotFound}) != KindNotFound {
		t.Error("KindOf should return the Error kind")
	}
	if KindOf(http.ErrHandlerTimeout) != KindUnavailable {
		t.Error("KindOf(foreign error) should be unavailable")
	}
}

func TestExtractRatings_IMDb(t *testing.T) {
	tests := []struct {
		name  string
		entry string
		want  int // -1 = absent
	}{
		{"normalised score", `{"source":"imdb","value":6.5,"score":65,"votes":150000,"url":64}`, 65},
		{"value out of 10", `{"source":"imdb","value":6.5,"score":null}`, 65},
		{"no data", `{"source":"imdb","value":null,"score":null}`, -1},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := extractRatings([]json.RawMessage{json.RawMessage(tc.entry)}).IMDb
			switch {
			case tc.want < 0:
				if got != nil {
					t.Fatalf("expected no score, got %d", got.Percent)
				}
			case got == nil || got.Percent != tc.want:
				t.Fatalf("expected %d, got %+v", tc.want, got)
			}
		})
	}
}
