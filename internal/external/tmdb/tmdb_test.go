package tmdb

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestNewClient(t *testing.T) {
	cfg := Config{
		APIKey:   "test-api-key",
		Language: "en-US",
		Timeout:  5 * time.Second,
	}

	client := NewClient(cfg)

	if client == nil {
		t.Fatal("expected client to be created")
	}
	if client.apiKey != "test-api-key" {
		t.Errorf("expected API key 'test-api-key', got '%s'", client.apiKey)
	}
	if client.language != "en-US" {
		t.Errorf("expected language 'en-US', got '%s'", client.language)
	}
}

func TestNewClientDefaults(t *testing.T) {
	cfg := Config{
		APIKey: "test-api-key",
	}

	client := NewClient(cfg)

	if client.language != "en-US" {
		t.Errorf("expected default language 'en-US', got '%s'", client.language)
	}
	if client.httpClient.Timeout != defaultTimeout {
		t.Errorf("expected default timeout %v, got %v", defaultTimeout, client.httpClient.Timeout)
	}
}

func TestSearchMovie(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/search/movie" {
			t.Errorf("expected path '/search/movie', got '%s'", r.URL.Path)
		}
		query := r.URL.Query()
		if query.Get("query") != "The Matrix" {
			t.Errorf("expected query 'The Matrix', got '%s'", query.Get("query"))
		}
		if query.Get("year") != "1999" {
			t.Errorf("expected year '1999', got '%s'", query.Get("year"))
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"page":1,"results":[{"id":603,"title":"The Matrix","original_title":"The Matrix","release_date":"1999-03-30","overview":"A computer hacker learns about the true nature of reality.","vote_average":8.7,"popularity":58.123,"genre_ids":[28,878]}],"total_pages":1,"total_results":1}`))
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	year := 1999
	result, err := client.SearchMovie("The Matrix", &year)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if result.ID != 603 {
		t.Errorf("expected ID 603, got %d", result.ID)
	}
	if result.Title != "The Matrix" {
		t.Errorf("expected title 'The Matrix', got '%s'", result.Title)
	}
}

func TestSearchMovieNotFound(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"page":1,"results":[],"total_pages":0,"total_results":0}`))
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	_, err := client.SearchMovie("NonexistentMovie12345", nil)
	if err == nil {
		t.Fatal("expected error for movie not found")
	}
}

func TestExtractYear(t *testing.T) {
	tests := []struct {
		name     string
		dateStr  string
		expected int
	}{
		{"valid date", "2024-01-15", 2024},
		{"valid date 1999", "1999-03-30", 1999},
		{"empty string", "", 0},
		{"invalid format", "invalid", 0},
		{"year only", "2024", 2024},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result := ExtractYear(tt.dateStr)
			if result != tt.expected {
				t.Errorf("expected %d, got %d", tt.expected, result)
			}
		})
	}
}

// movieJSON is a minimal valid search response used across cache/rate-limit tests.
const movieJSON = `{"page":1,"results":[{"id":1,"title":"Test","original_title":"Test","release_date":"2020-01-01","vote_average":7.0,"popularity":10.0,"genre_ids":[]}],"total_pages":1,"total_results":1}`

// newTestClient creates a client pointed at the provided test server URL.
func newTestClient(serverURL string, rps float64) *Client {
	c := NewClient(Config{
		APIKey:            "test-key",
		Language:          "en-US",
		RequestsPerSecond: rps,
	})
	baseURL = serverURL
	return c
}

func TestCacheHitSkipsHTTP(t *testing.T) {
	callCount := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		callCount++
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, movieJSON)
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	year := 2020
	if _, err := client.SearchMovie("Test", &year); err != nil {
		t.Fatalf("first call failed: %v", err)
	}
	if _, err := client.SearchMovie("Test", &year); err != nil {
		t.Fatalf("second call failed: %v", err)
	}

	if callCount != 1 {
		t.Errorf("expected 1 HTTP call (cache hit on second), got %d", callCount)
	}
}

func TestRateLimitingDisabledWhenZero(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, movieJSON)
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	start := time.Now()
	year := 2020
	// Use different titles to avoid cache hits
	for i := 0; i < 3; i++ {
		title := fmt.Sprintf("Movie%d", i)
		_ = client.cache // clear cache between calls by using distinct titles
		if _, err := client.SearchMovie(title, &year); err != nil {
			t.Fatalf("call %d failed: %v", i, err)
		}
	}
	elapsed := time.Since(start)

	// Without rate limiting, 3 calls should complete well under 500ms
	if elapsed > 500*time.Millisecond {
		t.Errorf("expected fast completion with rps=0, took %v", elapsed)
	}
}

func TestRetryAfterSecondsFormat(t *testing.T) {
	attempt := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		attempt++
		if attempt == 1 {
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, movieJSON)
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	start := time.Now()
	year := 2020
	_, err := client.SearchMovie("RetryTest", &year)
	elapsed := time.Since(start)

	if err != nil {
		t.Fatalf("expected success after retry, got: %v", err)
	}
	// The Retry-After: 1 sleep should have been observed
	if elapsed < 1*time.Second {
		t.Errorf("expected at least 1s wait for Retry-After, elapsed: %v", elapsed)
	}
	if attempt != 2 {
		t.Errorf("expected 2 attempts (429 then success), got %d", attempt)
	}
}

func TestRetryAfterHTTPDateFormat(t *testing.T) {
	attempt := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		attempt++
		if attempt == 1 {
			// Set Retry-After to a time in HTTP-date format. HTTP-date (RFC1123)
			// has only whole-second precision, so the base time is truncated to
			// the second boundary before adding the margin — otherwise the
			// truncation performed by Format could drop up to ~999ms and push
			// the encoded time below the 1s the assertion below expects.
			retryAt := time.Now().Truncate(time.Second).Add(2 * time.Second).UTC().Format(http.TimeFormat)
			w.Header().Set("Retry-After", retryAt)
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, movieJSON)
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	start := time.Now()
	year := 2020
	_, err := client.SearchMovie("DateFormatTest", &year)
	elapsed := time.Since(start)

	if err != nil {
		t.Fatalf("expected success after retry, got: %v", err)
	}
	// Upper bound is generous: elapsed includes not just the Retry-After wait
	// (up to ~2s from the truncation margin above) but also makeRequest's own
	// retry.Config backoff (InitialBackoff 1s, +/-10% jitter) applied before
	// the retry fires, pushing the worst case to ~3.2s.
	if elapsed < 1*time.Second || elapsed >= 5*time.Second {
		t.Errorf("expected wait between 1s and 5s for HTTP-date Retry-After, elapsed: %v", elapsed)
	}
	if attempt != 2 {
		t.Errorf("expected 2 attempts, got %d", attempt)
	}
}

func TestFormatGenres(t *testing.T) {
	tests := []struct {
		name     string
		genres   []Genre
		expected string
	}{
		{
			name:     "empty genres",
			genres:   []Genre{},
			expected: "",
		},
		{
			name: "single genre",
			genres: []Genre{
				{ID: 28, Name: "Action"},
			},
			expected: "Action",
		},
		{
			name: "multiple genres",
			genres: []Genre{
				{ID: 28, Name: "Action"},
				{ID: 878, Name: "Science Fiction"},
				{ID: 53, Name: "Thriller"},
			},
			expected: "Action, Science Fiction, Thriller",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result := FormatGenres(tt.genres)
			if result != tt.expected {
				t.Errorf("expected '%s', got '%s'", tt.expected, result)
			}
		})
	}
}

func TestSearchMovies(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/search/movie" {
			t.Errorf("expected path '/search/movie', got '%s'", r.URL.Path)
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"page":1,"results":[{"id":603,"title":"The Matrix","original_title":"The Matrix","release_date":"1999-03-30","overview":"A computer hacker learns about the true nature of reality.","vote_average":8.7,"popularity":58.123,"genre_ids":[28,878]},{"id":604,"title":"The Matrix Reloaded","original_title":"The Matrix Reloaded","release_date":"2003-05-15","overview":"The second movie.","vote_average":7.5,"popularity":45.123,"genre_ids":[28,878]}],"total_pages":1,"total_results":2}`))
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	results, err := client.SearchMovies("The Matrix", nil)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if len(results) != 2 {
		t.Fatalf("expected 2 results, got %d", len(results))
	}
	if results[0].ID != 603 || results[0].Title != "The Matrix" {
		t.Errorf("unexpected first result: %+v", results[0])
	}
	if results[1].ID != 604 || results[1].Title != "The Matrix Reloaded" {
		t.Errorf("unexpected second result: %+v", results[1])
	}
}

func TestSystemStatus(t *testing.T) {
	t.Run("success", func(t *testing.T) {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/configuration" {
				t.Errorf("expected path /configuration, got %s", r.URL.Path)
			}
			w.Header().Set("Content-Type", "application/json")
			w.Write([]byte(`{"images":{}}`))
		}))
		defer server.Close()

		client := newTestClient(server.URL, 0)

		if err := client.SystemStatus(context.Background()); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})

	t.Run("timeout", func(t *testing.T) {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			time.Sleep(200 * time.Millisecond)
			w.WriteHeader(http.StatusOK)
		}))
		defer server.Close()

		client := newTestClient(server.URL, 0)

		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
		defer cancel()

		err := client.SystemStatus(ctx)
		if err == nil {
			t.Fatal("expected timeout error")
		}
		if !errors.Is(err, context.DeadlineExceeded) {
			t.Errorf("expected a context.DeadlineExceeded error, got %v", err)
		}
	})

	t.Run("unauthorized", func(t *testing.T) {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusUnauthorized)
			w.Write([]byte(`{"status_message":"Invalid API key"}`))
		}))
		defer server.Close()

		client := newTestClient(server.URL, 0)

		err := client.SystemStatus(context.Background())
		if err == nil {
			t.Fatal("expected unauthorized error")
		}
		var statusErr *StatusError
		if !errors.As(err, &statusErr) {
			t.Fatalf("expected a *StatusError, got %T: %v", err, err)
		}
		if statusErr.StatusCode() != http.StatusUnauthorized {
			t.Errorf("expected status 401, got %d", statusErr.StatusCode())
		}
	})
}

func TestSearchTVShows(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/search/tv" {
			t.Errorf("expected path '/search/tv', got '%s'", r.URL.Path)
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"page":1,"results":[{"id":1406,"name":"Squid Game","original_name":"Squid Game","first_air_date":"2021-09-17","overview":"Hundreds of cash-strapped players...","vote_average":8.4,"popularity":95.123,"genre_ids":[9648]}],"total_pages":1,"total_results":1}`))
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	results, err := client.SearchTVShows("Squid Game")
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if len(results) != 1 {
		t.Fatalf("expected 1 result, got %d", len(results))
	}
	if results[0].ID != 1406 || results[0].Name != "Squid Game" {
		t.Errorf("unexpected result: %+v", results[0])
	}
}

func TestDetailsDecodeVoteAverageAndCount(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/movie/603":
			fmt.Fprint(w, `{"id":603,"title":"The Matrix","vote_average":8.2,"vote_count":25000}`)
		case "/tv/247718":
			fmt.Fprint(w, `{"id":247718,"name":"MobLand","vote_average":8.6,"vote_count":1386}`)
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	origBase := baseURL
	SetBaseURL(server.URL)
	defer SetBaseURL(origBase)

	client := NewClient(Config{APIKey: "k", Timeout: 5 * time.Second})

	movie, err := client.GetMovieDetails(603)
	if err != nil {
		t.Fatalf("GetMovieDetails: %v", err)
	}
	if movie.VoteAverage != 8.2 || movie.VoteCount != 25000 {
		t.Errorf("movie vote_average/vote_count = %v/%d, want 8.2/25000", movie.VoteAverage, movie.VoteCount)
	}

	show, err := client.GetTVShowDetails(247718)
	if err != nil {
		t.Fatalf("GetTVShowDetails: %v", err)
	}
	if show.VoteAverage != 8.6 || show.VoteCount != 1386 {
		t.Errorf("show vote_average/vote_count = %v/%d, want 8.6/1386", show.VoteAverage, show.VoteCount)
	}
}

func TestUserScorePercent(t *testing.T) {
	tests := []struct {
		name      string
		average   float64
		votes     int
		wantScore int
		wantOK    bool
	}{
		{"typical", 8.6, 1386, 86, true},
		{"rounds half up", 7.65, 10, 77, true},
		{"rounds down", 7.64, 10, 76, true},
		{"floating point artefact", 5.8, 3, 58, true},
		{"perfect", 10, 5, 100, true},
		{"zero average with votes is a real 0", 0, 4, 0, true},
		{"zero votes means no score", 8.6, 0, 0, false},
		{"negative votes means no score", 8.6, -1, 0, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			score, ok := UserScorePercent(tt.average, tt.votes)
			if ok != tt.wantOK || score != tt.wantScore {
				t.Errorf("UserScorePercent(%v, %d) = (%d, %v), want (%d, %v)",
					tt.average, tt.votes, score, ok, tt.wantScore, tt.wantOK)
			}
		})
	}
}

func TestRateLimitExhaustedWrapsSentinel(t *testing.T) {
	attempts := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		attempts++
		w.WriteHeader(http.StatusTooManyRequests)
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	_, err := client.GetMovieDetails(603)
	if err == nil {
		t.Fatal("expected an error after retries are exhausted")
	}
	if !errors.Is(err, ErrRateLimited) {
		t.Fatalf("errors.Is(err, ErrRateLimited) = false for %v", err)
	}
	if err.Error() != "TMDB API rate limit exceeded" {
		t.Errorf("message changed: %q", err.Error())
	}
	if attempts != 3 {
		t.Errorf("expected 3 attempts, got %d", attempts)
	}
}

func TestRateLimitingHoldsUnderConcurrentRequests(t *testing.T) {
	const requests = 4
	const interval = 100 * time.Millisecond
	// Arrival times are read server-side, so allow for scheduling jitter.
	const jitter = 30 * time.Millisecond

	var mu sync.Mutex
	var arrivals []time.Time
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		arrivals = append(arrivals, time.Now())
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, movieJSON)
	}))
	defer server.Close()

	client := newTestClient(server.URL, float64(time.Second/interval))

	var wg sync.WaitGroup
	for i := 0; i < requests; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			// Distinct titles, so that none is answered from the cache.
			if _, err := client.SearchMovies(fmt.Sprintf("Movie%d", i), nil); err != nil {
				t.Errorf("request %d failed: %v", i, err)
			}
		}(i)
	}
	wg.Wait()

	if len(arrivals) != requests {
		t.Fatalf("expected %d requests, got %d", requests, len(arrivals))
	}
	sort.Slice(arrivals, func(i, j int) bool { return arrivals[i].Before(arrivals[j]) })
	for i := 1; i < len(arrivals); i++ {
		if gap := arrivals[i].Sub(arrivals[i-1]); gap < interval-jitter {
			t.Errorf("requests %d and %d are %v apart, want at least %v", i-1, i, gap, interval)
		}
	}
}

func TestFindTVShowByTVDBID(t *testing.T) {
	calls := map[string]int{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if got := r.URL.Query().Get("external_source"); got != "tvdb_id" {
			t.Errorf("expected external_source=tvdb_id, got %q", got)
		}
		calls[r.URL.Path]++
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/find/1":
			fmt.Fprint(w, `{"movie_results":[],"tv_results":[{"id":10,"name":"Found","poster_path":"/found.jpg"}]}`)
		case "/find/2":
			fmt.Fprint(w, `{"movie_results":[],"tv_results":[]}`)
		default:
			w.WriteHeader(http.StatusInternalServerError)
		}
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)

	for i := 0; i < 2; i++ {
		show, err := client.FindTVShowByTVDBID(context.Background(), 1)
		if err != nil || show == nil || show.PosterPath == nil || *show.PosterPath != "/found.jpg" {
			t.Fatalf("expected the show and its poster, got %+v, %v", show, err)
		}
		if show, err := client.FindTVShowByTVDBID(context.Background(), 2); err != nil || show != nil {
			t.Fatalf("expected no show and no error, got %+v, %v", show, err)
		}
		if _, err := client.FindTVShowByTVDBID(context.Background(), 3); err == nil {
			t.Fatal("expected an error for a failed lookup")
		}
	}

	// Answers are reused, empty ones included; a failure is tried again.
	for path, want := range map[string]int{"/find/1": 1, "/find/2": 1, "/find/3": 2} {
		if calls[path] != want {
			t.Errorf("expected %d requests to %s, got %d", want, path, calls[path])
		}
	}
}

func TestQueuedLookupsDoNotDelayASearch(t *testing.T) {
	var mu sync.Mutex
	var paths []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		paths = append(paths, r.URL.Path)
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{"tv_results":[],"results":[]}`)
	}))
	defer server.Close()

	client := newTestClient(server.URL, 10)

	var wg sync.WaitGroup
	for id := 1; id <= 5; id++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			if _, err := client.FindTVShowByTVDBID(context.Background(), id); err != nil {
				t.Errorf("lookup %d failed: %v", id, err)
			}
		}(id)
	}
	// Let the lookups queue before the search arrives.
	time.Sleep(20 * time.Millisecond)
	if _, err := client.SearchMovies("Typed", nil); err != nil {
		t.Fatalf("search failed: %v", err)
	}
	wg.Wait()

	// One lookup has been sent and one holds a slot: the search is next.
	if len(paths) != 6 || paths[2] != "/search/movie" {
		t.Errorf("expected the search to be the third request of six, got %v", paths)
	}
}

func TestCancelledLookupSendsNothing(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{"tv_results":[]}`)
	}))
	defer server.Close()

	client := newTestClient(server.URL, 0)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	if _, err := client.FindTVShowByTVDBID(ctx, 1); !errors.Is(err, context.Canceled) {
		t.Errorf("expected the cancellation, got %v", err)
	}
	if calls != 0 {
		t.Errorf("expected no request, got %d", calls)
	}
}

func TestTransportErrorsKeepTheAPIKeyOut(t *testing.T) {
	server := httptest.NewServer(http.NotFoundHandler())
	server.Close() // nothing listens: every request fails in transport

	client := newTestClient(server.URL, 0)

	_, searchErr := client.SearchMovies("Test", nil)
	for name, err := range map[string]error{"search": searchErr, "status": client.SystemStatus(context.Background())} {
		if err == nil {
			t.Fatalf("%s: expected an error", name)
		}
		if strings.Contains(err.Error(), "test-key") || strings.Contains(err.Error(), "api_key") {
			t.Errorf("%s: the error quotes the API key: %v", name, err)
		}
	}
}
