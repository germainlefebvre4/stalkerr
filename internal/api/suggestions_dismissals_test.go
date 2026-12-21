package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/ratings"
)

type dismissalsBody struct {
	Data       []DismissedSuggestion `json:"data"`
	Total      int64                 `json:"total"`
	Limit      int                   `json:"limit"`
	Offset     int                   `json:"offset"`
	TotalPages int                   `json:"total_pages"`
}

func dismissalRequest(t *testing.T, server *Server, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	req, err := http.NewRequest(method, path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)
	return w
}

func postDismissal(t *testing.T, server *Server, body string) *httptest.ResponseRecorder {
	t.Helper()
	return dismissalRequest(t, server, http.MethodPost, "/api/v1/suggestions/dismissals", body)
}

func listDismissals(t *testing.T, server *Server, query string) (int, dismissalsBody, string) {
	t.Helper()
	w := dismissalRequest(t, server, http.MethodGet, "/api/v1/suggestions/dismissals"+query, "")
	var body dismissalsBody
	if w.Code == http.StatusOK {
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatalf("decode: %v: %s", err, w.Body.String())
		}
	}
	return w.Code, body, w.Body.String()
}

// dismissAt records a dismissal directly, at a chosen time.
func (s *sgSeed) dismissAt(mediaType string, tmdbID int, at time.Time) {
	s.t.Helper()
	row := models.SuggestionDismissal{MediaType: mediaType, TMDBID: tmdbID, DismissedAt: at}
	if err := s.db.Create(&row).Error; err != nil {
		s.t.Fatal(err)
	}
}

func (s *sgSeed) dismissalCount() int64 {
	var n int64
	if err := s.db.Model(&models.SuggestionDismissal{}).Count(&n).Error; err != nil {
		s.t.Fatal(err)
	}
	return n
}

func TestDismiss_FirstCallRecordsTheTitle(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()

	w := postDismissal(t, server, `{"media_type":"movie","tmdb_id":603}`)
	if w.Code != http.StatusCreated {
		t.Fatalf("status %d: %s", w.Code, w.Body.String())
	}
	var got DismissalResponse
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.MediaType != "movie" || got.TMDBID != 603 || !got.DismissedAt.Equal(suggestionsTestNow) {
		t.Errorf("response = %+v, want movie 603 at %v", got, suggestionsTestNow)
	}
	var row models.SuggestionDismissal
	if err := s.db.First(&row, "media_type = ? AND tmdb_id = ?", "movie", 603).Error; err != nil {
		t.Fatalf("dismissal not recorded: %v", err)
	}
	if !row.DismissedAt.Equal(suggestionsTestNow) {
		t.Errorf("dismissed_at = %v, want %v", row.DismissedAt, suggestionsTestNow)
	}
}

func TestDismiss_RepeatKeepsTheOriginalTime(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()

	if w := postDismissal(t, server, `{"media_type":"tv","tmdb_id":42}`); w.Code != http.StatusCreated {
		t.Fatalf("first call status %d: %s", w.Code, w.Body.String())
	}
	suggestionsNow = func() time.Time { return suggestionsTestNow.Add(48 * time.Hour) }

	w := postDismissal(t, server, `{"media_type":"tv","tmdb_id":42}`)
	if w.Code != http.StatusOK {
		t.Fatalf("repeat status %d, want 200: %s", w.Code, w.Body.String())
	}
	var got DismissalResponse
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if !got.DismissedAt.Equal(suggestionsTestNow) {
		t.Errorf("repeat answered %v, want the original %v", got.DismissedAt, suggestionsTestNow)
	}
	if n := s.dismissalCount(); n != 1 {
		t.Errorf("%d dismissal rows, want 1", n)
	}
	var row models.SuggestionDismissal
	if err := s.db.First(&row).Error; err != nil {
		t.Fatal(err)
	}
	if !row.DismissedAt.Equal(suggestionsTestNow) {
		t.Errorf("stored dismissed_at = %v, want unchanged %v", row.DismissedAt, suggestionsTestNow)
	}
}

func TestDismiss_RejectsInvalidInput(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()

	cases := map[string]string{
		"unknown type":    `{"media_type":"anime","tmdb_id":1}`,
		"missing type":    `{"tmdb_id":1}`,
		"missing id":      `{"media_type":"movie"}`,
		"zero id":         `{"media_type":"movie","tmdb_id":0}`,
		"negative id":     `{"media_type":"movie","tmdb_id":-5}`,
		"id is a string":  `{"media_type":"movie","tmdb_id":"abc"}`,
		"not json":        `media_type=movie`,
		"empty body":      ``,
		"type in capital": `{"media_type":"Movie","tmdb_id":1}`,
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			w := postDismissal(t, server, body)
			if w.Code != http.StatusBadRequest {
				t.Fatalf("status %d, want 400: %s", w.Code, w.Body.String())
			}
			var e ErrorResponse
			if err := json.Unmarshal(w.Body.Bytes(), &e); err != nil || e.Error == "" {
				t.Errorf("want an error code, got %s", w.Body.String())
			}
		})
	}
	if n := s.dismissalCount(); n != 0 {
		t.Errorf("%d rows recorded by invalid requests, want 0", n)
	}
}

func TestDismiss_IsPerTypeAndIdentifiesATitle(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()

	// Same id for a movie and a series: two titles, two dismissals.
	postDismissal(t, server, `{"media_type":"movie","tmdb_id":7}`)
	postDismissal(t, server, `{"media_type":"tv","tmdb_id":7}`)
	if n := s.dismissalCount(); n != 2 {
		t.Errorf("%d rows, want 2", n)
	}

	// A series with many episode lines is one dismissal.
	for ep := 1; ep <= 40; ep++ {
		id := s.episode(9, ep, "Long Show")
		s.line(nil, &id, models.StateProcessed, sgDaysAgo(100))
	}
	postDismissal(t, server, `{"media_type":"tv","tmdb_id":9}`)
	if n := s.dismissalCount(); n != 3 {
		t.Errorf("%d rows after dismissing a 40-episode series, want 3", n)
	}
}

func TestListDismissals_NewestFirstWithResolvedTitles(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()

	s.movie(603, "The Matrix") // year 1990 + n, resolved from the stored row
	s.episode(1399, 1, "Pilot Show")
	s.episode(1399, 2, "Pilot Show")
	s.dismissAt(models.MediaTypeMovie, 603, sgDaysAgo(3))
	s.dismissAt(models.MediaTypeTV, 1399, sgDaysAgo(1))
	s.dismissAt(models.MediaTypeMovie, 99999, sgDaysAgo(2)) // not stored any more

	code, body, raw := listDismissals(t, server, "")
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.Total != 3 || len(body.Data) != 3 || body.Limit != defaultLimit || body.Offset != 0 || body.TotalPages != 1 {
		t.Fatalf("envelope = %+v", body)
	}
	wantOrder := []int{1399, 99999, 603}
	for i, e := range body.Data {
		if e.TMDBID != wantOrder[i] {
			t.Fatalf("order = %v, want %v (latest dismissal first)", dismissedIDs(body.Data), wantOrder)
		}
	}

	tv, gone, movie := body.Data[0], body.Data[1], body.Data[2]
	if tv.MediaType != "tv" || tv.Title != "Pilot Show" || tv.Year != 2015 {
		t.Errorf("series entry = %+v, want one entry with its title and year despite two episode rows", tv)
	}
	if movie.Title != "The Matrix" || movie.Year == 0 {
		t.Errorf("movie entry = %+v, want title and year", movie)
	}
	if gone.Title != "" || gone.Year != 0 || gone.MediaType != "movie" {
		t.Errorf("unknown title entry = %+v, want only type and id", gone)
	}
	if !movie.DismissedAt.Equal(sgDaysAgo(3)) {
		t.Errorf("dismissed_at = %v, want %v", movie.DismissedAt, sgDaysAgo(3))
	}

	// The title is omitted from the JSON, not sent empty.
	if strings.Contains(raw, `"title":""`) {
		t.Errorf("an unknown title must omit the title field: %s", raw)
	}
}

func dismissedIDs(entries []DismissedSuggestion) []int {
	out := make([]int, len(entries))
	for i, e := range entries {
		out[i] = e.TMDBID
	}
	return out
}

func TestListDismissals_Pagination(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()
	for i := 1; i <= 5; i++ {
		s.dismissAt(models.MediaTypeMovie, i, sgDaysAgo(10-i))
	}

	_, page2, _ := listDismissals(t, server, "?limit=2&offset=2")
	if page2.Total != 5 || page2.TotalPages != 3 || page2.Limit != 2 || page2.Offset != 2 {
		t.Fatalf("envelope = %+v", page2)
	}
	if got := dismissedIDs(page2.Data); !sameInts(got, []int{3, 2}) {
		t.Errorf("page 2 = %v, want [3 2]", got)
	}
}

func TestListDismissals_Empty(t *testing.T) {
	newSuggestionsSeed(t)
	server := NewServer()

	code, body, raw := listDismissals(t, server, "")
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.Total != 0 || len(body.Data) != 0 {
		t.Errorf("body = %+v, want empty", body)
	}
	var generic map[string]json.RawMessage
	if err := json.Unmarshal([]byte(raw), &generic); err != nil {
		t.Fatal(err)
	}
	if string(generic["data"]) != "[]" {
		t.Errorf("data = %s, want []", generic["data"])
	}
}

func TestRestore_RemovesTheDismissal(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()
	s.dismissAt(models.MediaTypeMovie, 603, sgDaysAgo(1))
	s.dismissAt(models.MediaTypeTV, 603, sgDaysAgo(1))

	w := dismissalRequest(t, server, http.MethodDelete, "/api/v1/suggestions/dismissals/movie/603", "")
	if w.Code != http.StatusNoContent {
		t.Fatalf("status %d: %s", w.Code, w.Body.String())
	}
	var left []models.SuggestionDismissal
	if err := s.db.Find(&left).Error; err != nil {
		t.Fatal(err)
	}
	if len(left) != 1 || left[0].MediaType != models.MediaTypeTV {
		t.Errorf("rows left = %+v, want only the tv dismissal with the same id", left)
	}
}

func TestRestore_IsIdempotent(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()
	s.dismissAt(models.MediaTypeMovie, 1, sgDaysAgo(1))

	for _, path := range []string{
		"/api/v1/suggestions/dismissals/movie/777", // never dismissed
		"/api/v1/suggestions/dismissals/movie/1",
		"/api/v1/suggestions/dismissals/movie/1", // already restored
	} {
		if w := dismissalRequest(t, server, http.MethodDelete, path, ""); w.Code != http.StatusNoContent {
			t.Errorf("DELETE %s = %d, want 204", path, w.Code)
		}
	}
	if n := s.dismissalCount(); n != 0 {
		t.Errorf("%d rows left, want 0", n)
	}
}

func TestRestore_RejectsInvalidInput(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()
	s.dismissAt(models.MediaTypeMovie, 1, sgDaysAgo(1))

	for _, path := range []string{
		"/api/v1/suggestions/dismissals/anime/1",
		"/api/v1/suggestions/dismissals/movie/abc",
		"/api/v1/suggestions/dismissals/movie/0",
		"/api/v1/suggestions/dismissals/movie/-3",
	} {
		w := dismissalRequest(t, server, http.MethodDelete, path, "")
		if w.Code != http.StatusBadRequest {
			t.Errorf("DELETE %s = %d, want 400", path, w.Code)
		}
	}
	if n := s.dismissalCount(); n != 1 {
		t.Errorf("%d rows, want the dismissal untouched", n)
	}
}

// Dismissing and restoring only change the dismissal rows: no playlist line,
// movie or TV show, and no request to TMDB, MDBList, Radarr or Sonarr.
func TestDismissals_TouchNothingElseAndCallNoUpstream(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.scoredMovie(603, "Held", 90, 5000, sgDaysAgo(2))
	s.scoredSeries(1399, nil, "A Show", 85, sgDaysAgo(2))

	radarrFake := newArrFake(t, []map[string]any{{"id": 1, "tmdbId": 603}})
	sonarrFake := newArrFake(t, []map[string]any{{"id": 1, "tvdbId": 111}})
	server, _ := libraryTestServer(t, radarrFake.srv.URL, sonarrFake.srv.URL)

	var upstream int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&upstream, 1)
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer srv.Close()
	tmdb.SetBaseURL(srv.URL)
	server.tmdbClient = tmdb.NewClient(tmdb.Config{APIKey: "k"})
	server.ratings = ratings.NewService(func() ratings.TMDBSource {
		atomic.AddInt32(&upstream, 1)
		return nil
	})

	snapshot := func() string {
		var lines []models.ProcessedLine
		var movies []models.Movie
		var shows []models.TVShow
		var rates []models.MediaRating
		s.db.Order("id").Find(&lines)
		s.db.Order("id").Find(&movies)
		s.db.Order("id").Find(&shows)
		s.db.Order("id").Find(&rates)
		out, err := json.Marshal([]any{lines, movies, shows, rates})
		if err != nil {
			t.Fatal(err)
		}
		return string(out)
	}
	before := snapshot()

	postDismissal(t, server, `{"media_type":"movie","tmdb_id":603}`)
	postDismissal(t, server, `{"media_type":"tv","tmdb_id":1399}`)
	listDismissals(t, server, "")
	dismissalRequest(t, server, http.MethodDelete, "/api/v1/suggestions/dismissals/movie/603", "")
	dismissalRequest(t, server, http.MethodDelete, "/api/v1/suggestions/dismissals/tv/1399", "")

	if after := snapshot(); after != before {
		t.Errorf("dismissing and restoring changed playlist, movie, tv show or rating rows")
	}
	if n := atomic.LoadInt32(&upstream); n != 0 {
		t.Errorf("TMDB / MDBList reached %d time(s)", n)
	}
	if radarrFake.requests() != 0 || sonarrFake.requests() != 0 {
		t.Errorf("Radarr/Sonarr reached: radarr=%d sonarr=%d", radarrFake.requests(), sonarrFake.requests())
	}
}
