package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/config"
)

// arrFake is a fake Radarr or Sonarr that serves a fixed library and records
// the requests it receives.
type arrFake struct {
	srv      *httptest.Server
	mu       sync.Mutex
	methods  []string
	hits     int32
	fail     atomic.Bool
	response any
}

func newArrFake(t *testing.T, response any) *arrFake {
	t.Helper()
	f := &arrFake{response: response}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&f.hits, 1)
		f.mu.Lock()
		f.methods = append(f.methods, r.Method)
		f.mu.Unlock()
		if f.fail.Load() {
			http.Error(w, "boom", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(f.response); err != nil {
			t.Errorf("encode fake response: %v", err)
		}
	}))
	t.Cleanup(f.srv.Close)
	return f
}

func (f *arrFake) requests() int { return int(atomic.LoadInt32(&f.hits)) }

// libraryTestServer builds a Server whose library clock is controllable.
func libraryTestServer(t *testing.T, radarrURL, sonarrURL string) (*Server, *time.Time) {
	t.Helper()
	prev := config.Get()
	t.Cleanup(func() { config.SetConfig(prev) })
	cfg := &config.Config{}
	if radarrURL != "" {
		cfg.Radarr = config.RadarrConfig{URL: radarrURL, APIKey: "k"}
	}
	if sonarrURL != "" {
		cfg.Sonarr = config.SonarrConfig{URL: sonarrURL, APIKey: "k"}
	}
	config.SetConfig(cfg)

	server := NewServer()
	clock := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	server.library.now = func() time.Time { return clock }
	return server, &clock
}

var (
	radarrLibrary = []map[string]any{{"id": 1, "tmdbId": 603}, {"id": 2, "tmdbId": 604}}
	sonarrLibrary = []map[string]any{{"id": 1, "tvdbId": 111, "tmdbId": 222}, {"id": 2, "tvdbId": 333}}
)

func TestLibraryLookup_StatusPerService(t *testing.T) {
	setupTestDB(t)
	radarrFake := newArrFake(t, radarrLibrary)
	sonarrFake := newArrFake(t, sonarrLibrary)

	t.Run("both applied", func(t *testing.T) {
		server, _ := libraryTestServer(t, radarrFake.srv.URL, sonarrFake.srv.URL)
		res := server.arrLibLookup()
		if res.radarr.status != arrLibApplied || res.sonarr.status != arrLibApplied {
			t.Fatalf("statuses = %s / %s, want applied / applied", res.radarr.status, res.sonarr.status)
		}
		if _, ok := res.radarr.ids.tmdb[603]; !ok || len(res.radarr.ids.tmdb) != 2 {
			t.Errorf("radarr tmdb ids = %v", res.radarr.ids.tmdb)
		}
		if _, ok := res.sonarr.ids.tmdb[222]; !ok || len(res.sonarr.ids.tmdb) != 1 {
			t.Errorf("sonarr tmdb ids = %v, want only 222 (v3 series carry none)", res.sonarr.ids.tmdb)
		}
		if len(res.sonarr.ids.tvdb) != 2 {
			t.Errorf("sonarr tvdb ids = %v", res.sonarr.ids.tvdb)
		}
	})

	t.Run("not configured is never contacted", func(t *testing.T) {
		before := sonarrFake.requests()
		server, _ := libraryTestServer(t, radarrFake.srv.URL, "")
		res := server.arrLibLookup()
		if res.sonarr.status != arrLibNotConfigured {
			t.Errorf("sonarr status = %s, want not_configured", res.sonarr.status)
		}
		if res.radarr.status != arrLibApplied {
			t.Errorf("radarr status = %s, want applied", res.radarr.status)
		}
		if sonarrFake.requests() != before {
			t.Error("an unconfigured Sonarr received a request")
		}
	})

	t.Run("unreachable is unavailable", func(t *testing.T) {
		down := newArrFake(t, radarrLibrary)
		down.fail.Store(true)
		server, _ := libraryTestServer(t, down.srv.URL, sonarrFake.srv.URL)
		res := server.arrLibLookup()
		if res.radarr.status != arrLibUnavailable {
			t.Errorf("radarr status = %s, want unavailable", res.radarr.status)
		}
		if res.sonarr.status != arrLibApplied {
			t.Errorf("sonarr status = %s, want applied", res.sonarr.status)
		}
	})
}

func TestLibraryLookup_SnapshotIsReusedUntilItExpires(t *testing.T) {
	setupTestDB(t)
	radarrFake := newArrFake(t, radarrLibrary)
	sonarrFake := newArrFake(t, sonarrLibrary)
	server, clock := libraryTestServer(t, radarrFake.srv.URL, sonarrFake.srv.URL)

	server.arrLibLookup() // the zone request
	server.arrLibLookup() // the list request
	if radarrFake.requests() != 1 || sonarrFake.requests() != 1 {
		t.Fatalf("upstream requests = radarr %d sonarr %d, want 1 and 1", radarrFake.requests(), sonarrFake.requests())
	}

	*clock = clock.Add(arrLibSnapshotTTL - time.Second)
	server.arrLibLookup()
	if radarrFake.requests() != 1 {
		t.Errorf("snapshot refreshed before its expiry: %d requests", radarrFake.requests())
	}

	*clock = clock.Add(2 * time.Second)
	server.arrLibLookup()
	if radarrFake.requests() != 2 || sonarrFake.requests() != 2 {
		t.Errorf("after expiry = radarr %d sonarr %d requests, want 2 and 2", radarrFake.requests(), sonarrFake.requests())
	}
}

func TestLibraryLookup_ConcurrentRequestsShareOneRead(t *testing.T) {
	setupTestDB(t)
	radarrFake := newArrFake(t, radarrLibrary)
	sonarrFake := newArrFake(t, sonarrLibrary)
	server, _ := libraryTestServer(t, radarrFake.srv.URL, sonarrFake.srv.URL)

	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			res := server.arrLibLookup()
			if res.radarr.status != arrLibApplied {
				t.Errorf("radarr status = %s", res.radarr.status)
			}
		}()
	}
	wg.Wait()
	if radarrFake.requests() != 1 || sonarrFake.requests() != 1 {
		t.Errorf("concurrent lookups caused radarr %d sonarr %d requests, want 1 and 1", radarrFake.requests(), sonarrFake.requests())
	}
}

func TestLibraryLookup_FailureDoesNotReuseAnExpiredSnapshot(t *testing.T) {
	setupTestDB(t)
	radarrFake := newArrFake(t, radarrLibrary)
	server, clock := libraryTestServer(t, radarrFake.srv.URL, "")

	if res := server.arrLibLookup(); res.radarr.status != arrLibApplied {
		t.Fatalf("first status = %s", res.radarr.status)
	}

	*clock = clock.Add(arrLibSnapshotTTL + time.Minute)
	radarrFake.fail.Store(true)
	res := server.arrLibLookup()
	if res.radarr.status != arrLibUnavailable || len(res.radarr.ids.tmdb) != 0 {
		t.Errorf("after a failed refresh = %s with %d ids, want unavailable and none", res.radarr.status, len(res.radarr.ids.tmdb))
	}

	// The failure is remembered briefly instead of being retried per request.
	before := radarrFake.requests()
	server.arrLibLookup()
	if radarrFake.requests() != before {
		t.Error("a failed read was retried within the failure window")
	}

	*clock = clock.Add(arrLibFailureTTL + time.Second)
	radarrFake.fail.Store(false)
	if res := server.arrLibLookup(); res.radarr.status != arrLibApplied {
		t.Errorf("status after recovery = %s, want applied", res.radarr.status)
	}
}

func TestLibraryLookup_OnlySendsReadRequests(t *testing.T) {
	setupTestDB(t)
	radarrFake := newArrFake(t, radarrLibrary)
	sonarrFake := newArrFake(t, sonarrLibrary)
	server, _ := libraryTestServer(t, radarrFake.srv.URL, sonarrFake.srv.URL)
	server.arrLibLookup()

	for name, f := range map[string]*arrFake{"radarr": radarrFake, "sonarr": sonarrFake} {
		f.mu.Lock()
		for _, m := range f.methods {
			if m != http.MethodGet {
				t.Errorf("%s received a %s request, want GET only", name, m)
			}
		}
		f.mu.Unlock()
	}
}

func TestLibraryLookup_CredentialChangeInvalidatesTheSnapshot(t *testing.T) {
	setupTestDB(t)
	first := newArrFake(t, radarrLibrary)
	second := newArrFake(t, []map[string]any{{"id": 9, "tmdbId": 999}})
	server, _ := libraryTestServer(t, first.srv.URL, "")
	server.arrLibLookup()

	config.SetConfig(&config.Config{Radarr: config.RadarrConfig{URL: second.srv.URL, APIKey: "k"}})
	res := server.arrLibLookup()
	if _, ok := res.radarr.ids.tmdb[999]; !ok || second.requests() != 1 {
		t.Errorf("a new Radarr URL did not trigger a fresh read (ids %v, requests %d)", res.radarr.ids.tmdb, second.requests())
	}
}
