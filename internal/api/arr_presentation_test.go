package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/glefebvre/stalkeer/internal/external/radarr"
	"github.com/glefebvre/stalkeer/internal/external/sonarr"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
)

// useFakeTMDB gives the server a TMDB client answering the given body by path.
func useFakeTMDB(t *testing.T, server *Server, bodies map[string]string) {
	t.Helper()
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, ok := bodies[r.URL.Path]
		if !ok {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(body))
	}))
	t.Cleanup(upstream.Close)
	tmdb.SetBaseURL(upstream.URL)
	t.Cleanup(func() { tmdb.SetBaseURL("https://api.themoviedb.org/3") })
	server.tmdbClient = tmdb.NewClient(tmdb.Config{APIKey: "key"})
}

func getJSON(t *testing.T, server *Server, url string, into any) {
	t.Helper()
	req, _ := http.NewRequest("GET", url, nil)
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	if err := json.Unmarshal(w.Body.Bytes(), into); err != nil {
		t.Fatalf("failed to decode body: %v", err)
	}
}

func TestGetRadarrMovieMatches_PresentsUnmatchedMovieFromTMDB(t *testing.T) {
	setupTestDB(t)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/movie/1") {
			t.Errorf("unexpected Radarr call: %s", r.URL.Path)
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(radarr.Movie{ID: 1, Title: "Unknown", Year: 1993, TMDBID: 202, IMDBID: "tt1"})
	}))
	defer upstream.Close()
	newForceDownloadTestConfig(t, upstream.URL, "")
	server := NewServer()
	useFakeTMDB(t, server, map[string]string{
		"/movie/202": `{"id":202,"title":"Inconnu","release_date":"1993-06-18","overview":"Synopsis","genres":[{"name":"Action"},{"name":"Comédie"}]}`,
	})

	var body RadarrMovieMatchesResponse
	getJSON(t, server, "/api/v1/radarr/movies/1/matches", &body)

	if body.Matched || body.Movie == nil {
		t.Fatalf("expected an unmatched movie with a presentation, got %+v", body)
	}
	got := body.Movie
	if got.TMDBID != 202 || got.TMDBTitle != "Inconnu" || got.TMDBYear != 1993 {
		t.Errorf("unexpected identity: %+v", got)
	}
	if got.Genres == nil || *got.Genres != "Action, Comédie" || got.Overview == nil || *got.Overview != "Synopsis" {
		t.Errorf("unexpected presentation: %+v", got)
	}
	if got.IMDBID == nil || *got.IMDBID != "tt1" {
		t.Errorf("expected Radarr's IMDb id, got %v", got.IMDBID)
	}
}

func TestGetSonarrSeriesEpisodes_PresentsUnmatchedSeriesFromTMDB(t *testing.T) {
	setupTestDB(t)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if strings.HasSuffix(r.URL.Path, "/series/1") {
			json.NewEncoder(w).Encode(sonarr.Series{ID: 1, Title: "Unknown", TvdbID: 999, TMDBID: 7, IMDBID: "tt2", Monitored: true})
			return
		}
		json.NewEncoder(w).Encode([]sonarr.Episode{{SeasonNumber: 1, EpisodeNumber: 1, Monitored: true}})
	}))
	defer upstream.Close()
	newForceDownloadTestConfig(t, "", upstream.URL)
	server := NewServer()
	useFakeTMDB(t, server, map[string]string{
		"/tv/7": `{"id":7,"name":"Inconnue","first_air_date":"2026-01-02","overview":"Synopsis","genres":[{"name":"Drame"}]}`,
	})

	var body SonarrSeriesEpisodesResponse
	getJSON(t, server, "/api/v1/sonarr/series/1/episodes", &body)

	got := body.TVShow
	if got == nil || got.TMDBID != 7 || got.TMDBTitle != "Inconnue" || got.TMDBYear != 2026 {
		t.Fatalf("unexpected presentation: %+v", got)
	}
	if got.TVDBID == nil || *got.TVDBID != 999 || got.IMDBID == nil || *got.IMDBID != "tt2" {
		t.Errorf("expected Sonarr's external ids, got %+v", got)
	}
}

func TestGetTitleRatings_RejectsBadInput(t *testing.T) {
	setupTestDB(t)
	server := NewServer()

	for _, url := range []string{"/api/v1/ratings/book/1", "/api/v1/ratings/movie/0", "/api/v1/ratings/tv/abc"} {
		req, _ := http.NewRequest("GET", url, nil)
		w := httptest.NewRecorder()
		server.router.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Errorf("%s: expected 400, got %d", url, w.Code)
		}
	}
}
