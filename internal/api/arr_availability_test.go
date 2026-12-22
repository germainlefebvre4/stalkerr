package api

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/config"
	"github.com/glefebvre/stalkeer/internal/logger"
)

// probedArr is a fake Radarr or Sonarr whose health endpoint and API can be
// controlled separately. Its API keeps working whatever /ping answers, so a
// request sent to a service considered down is visible in calls.
type probedArr struct {
	srv        *httptest.Server
	pingStatus atomic.Int32
	pingHangs  atomic.Bool
	pings      atomic.Int32
	calls      atomic.Int32 // every request but /ping
}

func newProbedArr(t *testing.T, api http.HandlerFunc) *probedArr {
	t.Helper()
	f := &probedArr{}
	f.pingStatus.Store(http.StatusOK)
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/ping" {
			f.pings.Add(1)
			if f.pingHangs.Load() {
				<-r.Context().Done()
				return
			}
			w.WriteHeader(int(f.pingStatus.Load()))
			return
		}
		f.calls.Add(1)
		w.Header().Set("Content-Type", "application/json")
		if api == nil {
			_, _ = w.Write([]byte("[]"))
			return
		}
		api(w, r)
	}))
	t.Cleanup(f.srv.Close)
	return f
}

func (f *probedArr) goDown() { f.pingStatus.Store(http.StatusInternalServerError) }
func (f *probedArr) goUp()   { f.pingStatus.Store(http.StatusOK) }

// syncBuffer collects log output written from several goroutines.
type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) count(substr string) int {
	b.mu.Lock()
	defer b.mu.Unlock()
	return strings.Count(b.buf.String(), substr)
}

func captureAppLog(t *testing.T) *syncBuffer {
	t.Helper()
	logs := &syncBuffer{}
	original := logger.AppLogger()
	logger.SetAppLogger(logger.New(logger.Config{Output: logs, MinLevel: logger.LevelDebug}))
	t.Cleanup(func() { logger.SetAppLogger(original) })
	return logs
}

func shortProbeTimings(t *testing.T, interval, budget time.Duration) {
	t.Helper()
	prevInterval, prevBudget := arrProbeInterval, arrProbeBudget
	arrProbeInterval, arrProbeBudget = interval, budget
	t.Cleanup(func() { arrProbeInterval, arrProbeBudget = prevInterval, prevBudget })
}

func eventually(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting for %s", what)
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestArrAvailability_DownAndRecovery(t *testing.T) {
	setupTestDB(t)
	radarrFake := newProbedArr(t, nil)
	newForceDownloadTestConfig(t, radarrFake.srv.URL, "")
	a := newArrAvailability()
	isDown := func() bool { return a.radarr.isDown(radarrFake.srv.URL, "radarr-key") }

	if isDown() {
		t.Error("a service not probed yet must not be down")
	}

	radarrFake.goDown()
	a.probeRadarr(context.Background())
	if !isDown() {
		t.Error("want down after a 500 health check")
	}

	radarrFake.goUp()
	a.probeRadarr(context.Background())
	if isDown() {
		t.Error("want up again after a successful health check")
	}
}

func TestArrAvailability_UnansweredProbeIsDown(t *testing.T) {
	setupTestDB(t)
	shortProbeTimings(t, time.Hour, 50*time.Millisecond)
	radarrFake := newProbedArr(t, nil)
	radarrFake.pingHangs.Store(true)
	newForceDownloadTestConfig(t, radarrFake.srv.URL, "")
	a := newArrAvailability()

	a.probeRadarr(context.Background())
	if !a.radarr.isDown(radarrFake.srv.URL, "radarr-key") {
		t.Error("want down when the health check does not answer within its budget")
	}
}

func TestArrAvailability_ChangedSettingsAreUnknown(t *testing.T) {
	setupTestDB(t)
	radarrFake := newProbedArr(t, nil)
	radarrFake.goDown()
	newForceDownloadTestConfig(t, radarrFake.srv.URL, "")
	a := newArrAvailability()
	a.probeRadarr(context.Background())

	if a.radarr.isDown("http://elsewhere", "radarr-key") {
		t.Error("a changed URL must not be down before being probed")
	}
	if a.radarr.isDown(radarrFake.srv.URL, "other-key") {
		t.Error("a changed API key must not be down before being probed")
	}
}

func TestArrAvailability_UnconfiguredServiceIsNotContacted(t *testing.T) {
	setupTestDB(t)
	sonarrFake := newProbedArr(t, nil)
	newForceDownloadTestConfig(t, "", "")
	cfg := config.Get()
	cfg.Sonarr = config.SonarrConfig{URL: sonarrFake.srv.URL} // no API key
	config.SetConfig(cfg)
	a := newArrAvailability()

	a.probeSonarr(context.Background())
	if n := sonarrFake.pings.Load(); n != 0 {
		t.Errorf("%d probes sent to a service without API key", n)
	}
}

func TestArrAvailability_HangingServiceDoesNotDelayTheOther(t *testing.T) {
	setupTestDB(t)
	shortProbeTimings(t, time.Hour, 30*time.Second)
	radarrFake := newProbedArr(t, nil)
	radarrFake.pingHangs.Store(true)
	sonarrFake := newProbedArr(t, nil)
	sonarrFake.goDown()
	newForceDownloadTestConfig(t, radarrFake.srv.URL, sonarrFake.srv.URL)

	a := newArrAvailability()
	a.start()
	t.Cleanup(a.stop)

	eventually(t, "Sonarr to be marked down while Radarr hangs", func() bool {
		return a.sonarr.isDown(sonarrFake.srv.URL, "sonarr-key")
	})
}

func TestArrAvailability_LogsEachChangeOnce(t *testing.T) {
	setupTestDB(t)
	logs := captureAppLog(t)
	radarrFake := newProbedArr(t, nil)
	newForceDownloadTestConfig(t, radarrFake.srv.URL, "")
	a := newArrAvailability()
	probe := func(times int) {
		for range times {
			a.probeRadarr(context.Background())
		}
	}

	probe(2) // up from the start: nothing changes
	radarrFake.goDown()
	probe(3)
	if n := logs.count("service is down"); n != 1 {
		t.Errorf("%d down entries, want 1", n)
	}
	if logs.count("health check answered status 500") != 1 {
		t.Error("the down entry must carry the probe error")
	}
	if n := logs.count("service is up again"); n != 0 {
		t.Errorf("%d recovery entries before any recovery", n)
	}

	radarrFake.goUp()
	probe(3)
	if n := logs.count("service is up again"); n != 1 {
		t.Errorf("%d recovery entries, want 1", n)
	}
}

func TestArrAvailability_LogsFailureOfChangedSettings(t *testing.T) {
	setupTestDB(t)
	logs := captureAppLog(t)
	first, second := newProbedArr(t, nil), newProbedArr(t, nil)
	first.goDown()
	second.goDown()
	a := newArrAvailability()
	probeTwice := func(url string) {
		newForceDownloadTestConfig(t, url, "")
		a.probeRadarr(context.Background())
		a.probeRadarr(context.Background())
	}

	probeTwice(first.srv.URL)
	probeTwice(second.srv.URL)

	if n := logs.count("service is down"); n != 2 {
		t.Errorf("%d down entries, want one per configuration", n)
	}
}

func TestServer_ProbesOnlyBetweenRunAndShutdown(t *testing.T) {
	setupTestDB(t)
	logs := captureAppLog(t)
	shortProbeTimings(t, 20*time.Millisecond, 30*time.Second)
	radarrFake := newProbedArr(t, nil)
	sonarrFake := newProbedArr(t, nil)
	newForceDownloadTestConfig(t, radarrFake.srv.URL, sonarrFake.srv.URL)

	server := NewServer()
	time.Sleep(60 * time.Millisecond)
	if n := radarrFake.pings.Load() + sonarrFake.pings.Load(); n != 0 {
		t.Fatalf("NewServer alone sent %d probes", n)
	}

	runErr := make(chan error, 1)
	go func() { runErr <- server.Run(0) }()
	eventually(t, "both services to be probed repeatedly", func() bool {
		return radarrFake.pings.Load() >= 3 && sonarrFake.pings.Load() >= 3
	})

	// Shut down while a probe is in flight: it must be cancelled, not reported.
	radarrFake.pingHangs.Store(true)
	before := radarrFake.pings.Load()
	eventually(t, "a hanging probe", func() bool { return radarrFake.pings.Load() > before })

	done := make(chan error, 1)
	go func() { done <- server.Shutdown(context.Background()) }()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("Shutdown: %v", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("Shutdown did not end the probes")
	}
	if err := <-runErr; err != http.ErrServerClosed {
		t.Errorf("Run returned %v", err)
	}

	pings := radarrFake.pings.Load() + sonarrFake.pings.Load()
	time.Sleep(80 * time.Millisecond)
	if n := radarrFake.pings.Load() + sonarrFake.pings.Load(); n != pings {
		t.Errorf("%d probes sent after Shutdown", n-pings)
	}
	if n := logs.count("service is down"); n != 0 {
		t.Errorf("a probe cancelled by Shutdown was logged as an outage")
	}
}
