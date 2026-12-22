package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/glefebvre/stalkeer/internal/external/radarr"
	"github.com/glefebvre/stalkeer/internal/external/sonarr"
	"github.com/glefebvre/stalkeer/internal/models"
)

func getPosterPaths(t *testing.T, server *Server, url string) map[string]*string {
	t.Helper()
	req, _ := http.NewRequest("GET", url, nil)
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	var body struct {
		Data []struct {
			Title      string  `json:"title"`
			PosterPath *string `json:"poster_path"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("failed to decode body: %v", err)
	}
	posters := make(map[string]*string, len(body.Data))
	for _, item := range body.Data {
		posters[item.Title] = item.PosterPath
	}
	return posters
}

func TestListRadarrMonitoredMovies_PosterOfMatchedMovie(t *testing.T) {
	db := setupTestDB(t)
	poster := "/movie.jpg"
	if err := db.Create(&models.Movie{TMDBID: 101, TMDBTitle: "Held", TMDBYear: 2001, PosterPath: &poster}).Error; err != nil {
		t.Fatalf("failed to seed movie: %v", err)
	}

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode([]radarr.Movie{
			{ID: 1, Title: "Held", Year: 2001, TMDBID: 101, Monitored: true},
			{ID: 2, Title: "Unknown", Year: 1950, TMDBID: 202, Monitored: true},
		})
	}))
	defer upstream.Close()
	newForceDownloadTestConfig(t, upstream.URL, "")

	posters := getPosterPaths(t, NewServer(), "/api/v1/radarr/movies")

	if got := posters["Held"]; got == nil || *got != poster {
		t.Errorf("expected the matched movie's poster, got %v", got)
	}
	if got := posters["Unknown"]; got != nil {
		t.Errorf("expected no poster for an unmatched movie, got %q", *got)
	}
}

func TestListSonarrMonitoredSeries_PosterOfMatchedSeries(t *testing.T) {
	db := setupTestDB(t)
	poster := "/series.jpg"
	tvdbID, season, first, second := 555, 1, 1, 2
	// Only the second episode has the artwork: the row shows it all the same.
	for _, show := range []models.TVShow{
		{TMDBID: 7, TVDBID: &tvdbID, TMDBTitle: "Held", TMDBYear: 2010, Season: &season, Episode: &first},
		{TMDBID: 7, TVDBID: &tvdbID, TMDBTitle: "Held", TMDBYear: 2010, Season: &season, Episode: &second, PosterPath: &poster},
	} {
		if err := db.Create(&show).Error; err != nil {
			t.Fatalf("failed to seed episode: %v", err)
		}
	}

	upstream := sonarrTestServer(t,
		[]sonarr.Series{
			{ID: 1, Title: "Held", TvdbID: tvdbID, Monitored: true},
			{ID: 2, Title: "Unknown", TvdbID: 999, Monitored: true},
		},
		map[int][]sonarr.Episode{
			1: {
				{SeasonNumber: 1, EpisodeNumber: 1, Monitored: true},
				{SeasonNumber: 1, EpisodeNumber: 2, Monitored: true},
			},
			2: {{SeasonNumber: 1, EpisodeNumber: 1, Monitored: true}},
		},
	)
	defer upstream.Close()
	newForceDownloadTestConfig(t, "", upstream.URL)

	posters := getPosterPaths(t, NewServer(), "/api/v1/sonarr/series")

	if got := posters["Held"]; got == nil || *got != poster {
		t.Errorf("expected the matched series' poster, got %v", got)
	}
	if got := posters["Unknown"]; got != nil {
		t.Errorf("expected no poster for an unmatched series, got %q", *got)
	}
}

func TestListRadarrMonitoredMovies_PosterFromRadarr(t *testing.T) {
	db := setupTestDB(t)
	stored := "/stored.jpg"
	for _, movie := range []models.Movie{
		{TMDBID: 101, TMDBTitle: "Stored", TMDBYear: 2001, PosterPath: &stored},
		{TMDBID: 303, TMDBTitle: "Bare", TMDBYear: 2003},
	} {
		if err := db.Create(&movie).Error; err != nil {
			t.Fatalf("failed to seed movie: %v", err)
		}
	}

	radarrPoster := []radarr.Image{{CoverType: "poster", RemoteURL: "https://image.tmdb.org/t/p/original/radarr.jpg"}}
	calls := 0
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode([]radarr.Movie{
			{ID: 1, Title: "Stored", Year: 2001, TMDBID: 101, Monitored: true, Images: radarrPoster},
			{ID: 2, Title: "Unmatched", Year: 1950, TMDBID: 202, Monitored: true, Images: radarrPoster},
			{ID: 3, Title: "Bare", Year: 2003, TMDBID: 303, Monitored: true, Images: radarrPoster},
		})
	}))
	defer upstream.Close()
	newForceDownloadTestConfig(t, upstream.URL, "")

	posters := getPosterPaths(t, NewServer(), "/api/v1/radarr/movies")

	for title, want := range map[string]string{"Stored": stored, "Unmatched": "/radarr.jpg", "Bare": "/radarr.jpg"} {
		if got := posters[title]; got == nil || *got != want {
			t.Errorf("%s: expected poster %q, got %v", title, want, got)
		}
	}
	if calls != 1 {
		t.Errorf("expected the movie list to be the only upstream call, got %d", calls)
	}
}
