package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"path/filepath"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/models"
)

const (
	gatedTVDBID = 555
	gatedTMDBID = 42
)

// radarrAPI answers the movie list, the movie lookup by TMDB id (same path),
// one movie's detail and the rescan command.
func radarrAPI(moviePath string) http.HandlerFunc {
	movie := map[string]any{"id": 1, "tmdbId": gatedTMDBID, "title": "Dune", "year": 2021, "monitored": true, "path": moviePath}
	return func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v3/movie":
			_ = json.NewEncoder(w).Encode([]any{movie})
		case "/api/v3/movie/1":
			_ = json.NewEncoder(w).Encode(movie)
		default:
			_, _ = w.Write([]byte("{}"))
		}
	}
}

func sonarrAPI() http.HandlerFunc {
	series := map[string]any{"id": 1, "tvdbId": gatedTVDBID, "title": "Breaking Bad", "monitored": true}
	return func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v3/series":
			_ = json.NewEncoder(w).Encode([]any{series})
		case "/api/v3/series/1":
			_ = json.NewEncoder(w).Encode(series)
		case "/api/v3/episode":
			_ = json.NewEncoder(w).Encode([]any{map[string]any{"id": 10, "seriesId": 1, "seasonNumber": 1, "episodeNumber": 2, "monitored": true}})
		default:
			_, _ = w.Write([]byte("{}"))
		}
	}
}

// gatedServer builds a Server in front of a fake Radarr and Sonarr.
func gatedServer(t *testing.T) (*Server, *probedArr, *probedArr) {
	t.Helper()
	radarrFake := newProbedArr(t, radarrAPI(t.TempDir()))
	sonarrFake := newProbedArr(t, sonarrAPI())
	newForceDownloadTestConfig(t, radarrFake.srv.URL, sonarrFake.srv.URL)
	sonarrMatchCache.clear()
	t.Cleanup(sonarrMatchCache.clear)
	return NewServer(), radarrFake, sonarrFake
}

func markRadarrDown(t *testing.T, s *Server, f *probedArr) {
	t.Helper()
	f.goDown()
	s.availability.probeRadarr(context.Background())
	if !s.availability.radarr.isDown(f.srv.URL, "radarr-key") {
		t.Fatal("Radarr should be marked down")
	}
}

func markSonarrDown(t *testing.T, s *Server, f *probedArr) {
	t.Helper()
	f.goDown()
	s.availability.probeSonarr(context.Background())
	if !s.availability.sonarr.isDown(f.srv.URL, "sonarr-key") {
		t.Fatal("Sonarr should be marked down")
	}
}

func TestScreens_DownServiceIsNotCalled(t *testing.T) {
	screens := []struct {
		name, url, code, logged string
		sonarr                  bool
	}{
		{name: "radarr movie list", url: "/api/v1/radarr/movies", code: "radarr_unreachable", logged: `"screen":"movie list"`},
		{name: "radarr movie detail", url: "/api/v1/radarr/movies/1/matches", code: "radarr_unreachable", logged: `"screen":"movie detail"`},
		{name: "sonarr series list", url: "/api/v1/sonarr/series", code: "sonarr_unreachable", logged: `"screen":"series list"`, sonarr: true},
		{name: "sonarr filtered series list", url: "/api/v1/sonarr/series?filter=matched&refresh=true", code: "sonarr_unreachable", logged: `"screen":"series list"`, sonarr: true},
		{name: "sonarr series episodes", url: "/api/v1/sonarr/series/1/episodes", code: "sonarr_unreachable", logged: `"screen":"series episodes"`, sonarr: true},
	}

	for _, sc := range screens {
		t.Run(sc.name, func(t *testing.T) {
			setupTestDB(t)
			logs := captureAppLog(t)
			server, radarrFake, sonarrFake := gatedServer(t)
			fake, mark := radarrFake, markRadarrDown
			if sc.sonarr {
				fake, mark = sonarrFake, markSonarrDown
			}

			mark(t, server, fake)
			w := doReq(server, "GET", sc.url)
			if w.Code != http.StatusBadGateway {
				t.Fatalf("down: status %d, want 502: %s", w.Code, w.Body.String())
			}
			var body ErrorResponse
			if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil || body.Error != sc.code {
				t.Errorf("down: error %q (%v), want %q", body.Error, err, sc.code)
			}
			if n := fake.calls.Load(); n != 0 {
				t.Errorf("down: %d requests sent upstream", n)
			}
			if logs.count("marked down by availability probe") != 1 || logs.count(sc.logged) != 1 {
				t.Errorf("down: the skipped request is not logged with its cause and screen %s", sc.logged)
			}

			fake.goUp()
			server.availability.probeRadarr(context.Background())
			server.availability.probeSonarr(context.Background())
			if w := doReq(server, "GET", sc.url); w.Code != http.StatusOK {
				t.Fatalf("recovered: status %d, want 200: %s", w.Code, w.Body.String())
			}
			if fake.calls.Load() == 0 {
				t.Error("recovered: the service is not called again")
			}
		})
	}
}

func TestStats_DownServiceIsReportedWhileTheOtherIsComputed(t *testing.T) {
	for _, down := range []string{"radarr", "sonarr"} {
		t.Run(down+" down", func(t *testing.T) {
			setupTestDB(t)
			server, radarrFake, sonarrFake := gatedServer(t)
			if down == "radarr" {
				markRadarrDown(t, server, radarrFake)
			} else {
				markSonarrDown(t, server, sonarrFake)
			}

			w := doReq(server, "GET", "/api/v1/radarr-sonarr/stats")
			if w.Code != http.StatusOK {
				t.Fatalf("status %d: %s", w.Code, w.Body.String())
			}
			var stats RadarrSonarrStatsResponse
			if err := json.Unmarshal(w.Body.Bytes(), &stats); err != nil {
				t.Fatal(err)
			}

			if down == "radarr" {
				if stats.RadarrError != "radarr_unreachable" || stats.RadarrMonitored != nil || radarrFake.calls.Load() != 0 {
					t.Errorf("radarr section = %+v, %d calls", stats, radarrFake.calls.Load())
				}
				if stats.SonarrError != "" || stats.SonarrMonitored == nil || *stats.SonarrMonitored != 1 {
					t.Errorf("sonarr section must be computed: %+v", stats)
				}
			} else {
				if stats.SonarrError != "sonarr_unreachable" || stats.SonarrMonitored != nil || sonarrFake.calls.Load() != 0 {
					t.Errorf("sonarr section = %+v, %d calls", stats, sonarrFake.calls.Load())
				}
				if stats.RadarrError != "" || stats.RadarrMonitored == nil || *stats.RadarrMonitored != 1 {
					t.Errorf("radarr section must be computed: %+v", stats)
				}
			}
		})
	}
}

func TestLibraryLookup_DownService(t *testing.T) {
	setup := func(t *testing.T) (*Server, *time.Time, *probedArr, func(down bool)) {
		setupTestDB(t)
		radarrFake := newProbedArr(t, radarrAPI(""))
		server, clock := libraryTestServer(t, radarrFake.srv.URL, "")
		probe := func(down bool) {
			radarrFake.goUp()
			if down {
				radarrFake.goDown()
			}
			server.availability.probeRadarr(context.Background())
		}
		return server, clock, radarrFake, probe
	}

	t.Run("no snapshot, then recovery on the next request", func(t *testing.T) {
		server, _, fake, probe := setup(t)

		probe(true)
		if st := server.arrLibLookup().radarr; st.status != arrLibUnavailable {
			t.Errorf("status = %s, want unavailable", st.status)
		}
		if n := fake.calls.Load(); n != 0 {
			t.Errorf("%d library requests sent to a down service", n)
		}

		// Same instant: a remembered failure would still be served.
		probe(false)
		if st := server.arrLibLookup().radarr; st.status != arrLibApplied {
			t.Errorf("after recovery: status = %s, want applied", st.status)
		}
		if n := fake.calls.Load(); n != 1 {
			t.Errorf("after recovery: %d library requests, want 1", n)
		}
	})

	t.Run("Sonarr has its own gate", func(t *testing.T) {
		setupTestDB(t)
		sonarrFake := newProbedArr(t, sonarrAPI())
		server, _ := libraryTestServer(t, "", sonarrFake.srv.URL)
		sonarrFake.goDown()
		server.availability.probeSonarr(context.Background())

		if st := server.arrLibLookup().sonarr; st.status != arrLibUnavailable {
			t.Errorf("status = %s, want unavailable", st.status)
		}
		if n := sonarrFake.calls.Load(); n != 0 {
			t.Errorf("%d library requests sent to a down service", n)
		}

		sonarrFake.goUp()
		server.availability.probeSonarr(context.Background())
		if st := server.arrLibLookup().sonarr; st.status != arrLibApplied {
			t.Errorf("after recovery: status = %s, want applied", st.status)
		}
	})

	t.Run("valid snapshot is still used, expired one is not", func(t *testing.T) {
		server, clock, fake, probe := setup(t)
		server.arrLibLookup()
		probe(true)

		*clock = clock.Add(arrLibSnapshotTTL - time.Second)
		st := server.arrLibLookup().radarr
		if st.status != arrLibApplied {
			t.Errorf("status = %s, want applied from the snapshot", st.status)
		}
		if _, ok := st.ids.tmdb[gatedTMDBID]; !ok {
			t.Errorf("snapshot ids = %v", st.ids.tmdb)
		}

		*clock = clock.Add(2 * time.Second)
		if st := server.arrLibLookup().radarr; st.status != arrLibUnavailable {
			t.Errorf("expired snapshot: status = %s, want unavailable", st.status)
		}
		if n := fake.calls.Load(); n != 1 {
			t.Errorf("%d library requests, want only the first one", n)
		}
	})
}

// User actions and connectivity checks contact a service even when the probe
// found it down.
func TestActions_CallAServiceConsideredDown(t *testing.T) {
	forceURL := func(line models.ProcessedLine) string {
		return fmt.Sprintf("/api/v1/items/%d/force-download", line.ID)
	}
	streamURL := "http://127.0.0.1:1/stream"

	expectCall := func(t *testing.T, f *probedArr, action func()) {
		t.Helper()
		before := f.calls.Load()
		action()
		if f.calls.Load() == before {
			t.Error("the service was not called")
		}
	}

	t.Run("forced download of a movie", func(t *testing.T) {
		db := setupTestDB(t)
		server, radarrFake, _ := gatedServer(t)
		movie := models.Movie{TMDBID: gatedTMDBID + 1, TMDBTitle: "Arrival", TMDBYear: 2016}
		db.Create(&movie)
		line := models.ProcessedLine{LineContent: "x", LineHash: "gate-movie", LineURL: &streamURL, TvgName: "Arrival",
			ContentType: models.ContentTypeMovies, MovieID: &movie.ID, State: models.StateProcessed, ProcessedAt: time.Now()}
		db.Create(&line)
		markRadarrDown(t, server, radarrFake)

		expectCall(t, radarrFake, func() { doReq(server, "POST", forceURL(line)) })
	})

	t.Run("forced download of an episode", func(t *testing.T) {
		db := setupTestDB(t)
		server, _, sonarrFake := gatedServer(t)
		tvdbID, season, episode := gatedTVDBID+1, 1, 2
		show := models.TVShow{TMDBID: 7, TVDBID: &tvdbID, TMDBTitle: "Dark", TMDBYear: 2017, Season: &season, Episode: &episode}
		db.Create(&show)
		line := models.ProcessedLine{LineContent: "x", LineHash: "gate-episode", LineURL: &streamURL, TvgName: "Dark",
			ContentType: models.ContentTypeTVShows, TVShowID: &show.ID, State: models.StateProcessed, ProcessedAt: time.Now()}
		db.Create(&line)
		markSonarrDown(t, server, sonarrFake)

		expectCall(t, sonarrFake, func() { doReq(server, "POST", forceURL(line)) })
	})

	t.Run("path resync", func(t *testing.T) {
		db := setupTestDB(t)
		server, radarrFake, _ := gatedServer(t)
		dl := seedResyncMovieDownload(t, db, gatedTMDBID, filepath.Join(t.TempDir(), "movies", "Dune (2021)", "Dune (2021).mkv"))
		markRadarrDown(t, server, radarrFake)

		expectCall(t, radarrFake, func() { doReq(server, "POST", fmt.Sprintf("/api/v1/downloads/%d/resync-path", dl.ID)) })
	})

	t.Run("duplicate handling", func(t *testing.T) {
		db := setupTestDB(t)
		server, radarrFake, _ := gatedServer(t)
		dir := t.TempDir()
		a := writeMedia(t, filepath.Join(dir, "a.mkv"), "aaaa")
		b := writeMedia(t, filepath.Join(dir, "b.mkv"), "bb")
		ids, _ := seedDuplicateMovie(t, db, gatedTMDBID, a, b)
		markRadarrDown(t, server, radarrFake)

		expectCall(t, radarrFake, func() {
			decodeCandidates(t, doReq(server, "GET", fmt.Sprintf("/api/v1/downloads/%d/duplicate-candidates", ids[0])))
		})
	})

	t.Run("connectivity test", func(t *testing.T) {
		setupTestDB(t)
		server, radarrFake, sonarrFake := gatedServer(t)
		markRadarrDown(t, server, radarrFake)
		markSonarrDown(t, server, sonarrFake)

		expectCall(t, radarrFake, func() {
			postIntegrationTest(t, server, integrationTestRequest{Service: "radarr", URL: radarrFake.srv.URL, APIKey: "radarr-key"})
		})
		expectCall(t, sonarrFake, func() {
			postIntegrationTest(t, server, integrationTestRequest{Service: "sonarr", URL: sonarrFake.srv.URL, APIKey: "sonarr-key"})
		})
	})

	t.Run("system status", func(t *testing.T) {
		setupTestDB(t)
		server, radarrFake, sonarrFake := gatedServer(t)
		markRadarrDown(t, server, radarrFake)
		markSonarrDown(t, server, sonarrFake)

		expectCall(t, radarrFake, func() {
			expectCall(t, sonarrFake, func() { getSystemStatusResponse(t, server) })
		})
	})
}
