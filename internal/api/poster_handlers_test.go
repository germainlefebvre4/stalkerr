package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/glefebvre/stalkeer/internal/external/sonarr"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/models"
)

func getSeriesPosterResponse(server *Server, tvdbID string) *httptest.ResponseRecorder {
	req, _ := http.NewRequest("GET", "/api/v1/posters/series/"+tvdbID, nil)
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)
	return w
}

// stubTMDB points the server at a fake TMDB and returns its request count.
func stubTMDB(t *testing.T, server *Server, handler http.HandlerFunc) *int {
	t.Helper()
	calls := 0
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Content-Type", "application/json")
		handler(w, r)
	}))
	t.Cleanup(upstream.Close)
	tmdb.SetBaseURL(upstream.URL)
	t.Cleanup(func() { tmdb.SetBaseURL("https://api.themoviedb.org/3") })
	server.tmdbClient = tmdb.NewClient(tmdb.Config{APIKey: "test-key"})
	return &calls
}

func findAnswer(body string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, body) }
}

func assertPosterRedirect(t *testing.T, w *httptest.ResponseRecorder, posterPath string) {
	t.Helper()
	if w.Code != http.StatusFound {
		t.Fatalf("expected 302, got %d: %s", w.Code, w.Body.String())
	}
	if got, want := w.Header().Get("Location"), "https://image.tmdb.org/t/p/w342"+posterPath; got != want {
		t.Errorf("expected a redirect to %q, got %q", want, got)
	}
	if got := w.Header().Get("Cache-Control"); got != "private, max-age=86400" {
		t.Errorf("expected a one day browser cache, got %q", got)
	}
}

func assertPosterError(t *testing.T, w *httptest.ResponseRecorder, status int) {
	t.Helper()
	if w.Code != status {
		t.Fatalf("expected %d, got %d: %s", status, w.Code, w.Body.String())
	}
	if got := w.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("expected an error not to be cached, got %q", got)
	}
}

func seedEpisodePoster(t *testing.T, tvdbID int, posters ...string) {
	t.Helper()
	db := setupTestDB(t)
	for i, poster := range posters {
		season, episode := 1, i+1
		show := models.TVShow{TMDBID: 7, TVDBID: &tvdbID, TMDBTitle: "Held", TMDBYear: 2010, Season: &season, Episode: &episode}
		if poster != "" {
			show.PosterPath = &poster
		}
		if err := db.Create(&show).Error; err != nil {
			t.Fatalf("failed to seed episode: %v", err)
		}
	}
}

func TestGetSeriesPoster_StoredPosterNeedsNoTMDB(t *testing.T) {
	// The first episode has no artwork; of the others, the lowest ID wins.
	seedEpisodePoster(t, 555, "", "/first.jpg", "/second.jpg")
	newForceDownloadTestConfig(t, "", "")
	server := NewServer()

	server.tmdbClient = nil
	assertPosterRedirect(t, getSeriesPosterResponse(server, "555"), "/first.jpg")

	calls := stubTMDB(t, server, findAnswer(`{"tv_results":[{"id":1,"poster_path":"/other.jpg"}]}`))
	assertPosterRedirect(t, getSeriesPosterResponse(server, "555"), "/first.jpg")
	if *calls != 0 {
		t.Errorf("expected no TMDB call, got %d", *calls)
	}
}

func TestGetSeriesPoster_FoundOnTMDBOnce(t *testing.T) {
	seedEpisodePoster(t, 555, "")
	newForceDownloadTestConfig(t, "", "")
	server := NewServer()
	calls := stubTMDB(t, server, findAnswer(`{"tv_results":[{"id":1,"poster_path":"/tmdb.jpg"}]}`))

	assertPosterRedirect(t, getSeriesPosterResponse(server, "555"), "/tmdb.jpg")
	assertPosterRedirect(t, getSeriesPosterResponse(server, "555"), "/tmdb.jpg")
	if *calls != 1 {
		t.Errorf("expected a single TMDB call, got %d", *calls)
	}
}

func TestGetSeriesPoster_NoPosterExists(t *testing.T) {
	for name, body := range map[string]string{
		"unknown series":        `{"tv_results":[]}`,
		"series without poster": `{"tv_results":[{"id":1,"poster_path":null}]}`,
	} {
		t.Run(name, func(t *testing.T) {
			setupTestDB(t)
			newForceDownloadTestConfig(t, "", "")
			server := NewServer()
			calls := stubTMDB(t, server, findAnswer(body))

			assertPosterError(t, getSeriesPosterResponse(server, "555"), http.StatusNotFound)
			assertPosterError(t, getSeriesPosterResponse(server, "555"), http.StatusNotFound)
			if *calls != 1 {
				t.Errorf("expected a single TMDB call, got %d", *calls)
			}
		})
	}
}

func TestGetSeriesPoster_TMDBNotConfigured(t *testing.T) {
	setupTestDB(t)
	newForceDownloadTestConfig(t, "", "")
	server := NewServer()
	server.tmdbClient = nil

	assertPosterError(t, getSeriesPosterResponse(server, "555"), http.StatusNotFound)
}

func TestGetSeriesPoster_FailedLookupIsTriedAgain(t *testing.T) {
	setupTestDB(t)
	newForceDownloadTestConfig(t, "", "")
	server := NewServer()
	calls := stubTMDB(t, server, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	})

	assertPosterError(t, getSeriesPosterResponse(server, "555"), http.StatusBadGateway)
	assertPosterError(t, getSeriesPosterResponse(server, "555"), http.StatusBadGateway)
	if *calls != 2 {
		t.Errorf("expected the lookup to be tried again, got %d TMDB calls", *calls)
	}
}

func TestGetSeriesPoster_InvalidID(t *testing.T) {
	setupTestDB(t)
	newForceDownloadTestConfig(t, "", "")
	server := NewServer()
	calls := stubTMDB(t, server, findAnswer(`{"tv_results":[]}`))

	for _, id := range []string{"abc", "0", "-1", "1.5"} {
		assertPosterError(t, getSeriesPosterResponse(server, id), http.StatusBadRequest)
	}
	if *calls != 0 {
		t.Errorf("expected no TMDB call, got %d", *calls)
	}
}

func TestListSonarrMonitoredSeries_TVDBID(t *testing.T) {
	setupTestDB(t)
	upstream := sonarrTestServer(t,
		[]sonarr.Series{
			{ID: 1, Title: "Identified", TvdbID: 555, Monitored: true},
			{ID: 2, Title: "Unidentified", Monitored: true},
		},
		map[int][]sonarr.Episode{},
	)
	defer upstream.Close()
	newForceDownloadTestConfig(t, "", upstream.URL)

	req, _ := http.NewRequest("GET", "/api/v1/sonarr/series", nil)
	w := httptest.NewRecorder()
	NewServer().router.ServeHTTP(w, req)

	var body struct {
		Data []map[string]interface{} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("failed to decode body: %v", err)
	}
	if len(body.Data) != 2 {
		t.Fatalf("expected 2 series, got %d: %s", len(body.Data), w.Body.String())
	}
	if got := body.Data[0]["tvdb_id"]; got != float64(555) {
		t.Errorf("expected tvdb_id 555, got %v", got)
	}
	if _, present := body.Data[1]["tvdb_id"]; present {
		t.Errorf("expected tvdb_id to be omitted, got %v", body.Data[1]["tvdb_id"])
	}
}
