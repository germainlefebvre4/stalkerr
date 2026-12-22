package api

import (
	"context"
	"sync"
	"time"

	"github.com/glefebvre/stalkeer/internal/external/radarr"
	"github.com/glefebvre/stalkeer/internal/external/sonarr"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/settings"
)

// Not user settings; variables only so tests can shorten them.
var (
	// arrProbeInterval is the delay between two probes of a service.
	arrProbeInterval = 30 * time.Second
	// arrProbeBudget bounds one probe.
	arrProbeBudget = 5 * time.Second
)

// arrPinger is the health check of a Radarr or Sonarr client.
type arrPinger interface {
	Ping(ctx context.Context) error
}

// arrServiceAvailability remembers the outcome of the last probe of one service.
// Its zero value means "not probed yet", which screens treat as up.
type arrServiceAvailability struct {
	name string

	mu          sync.RWMutex
	fingerprint string // URL and key the outcome applies to
	down        bool
}

// isDown reports whether the last probe made with this URL and key failed. It is
// false for settings that have not been probed yet.
func (a *arrServiceAvailability) isDown(url, key string) bool {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.down && a.fingerprint == url+"\x00"+key
}

// blocks is isDown for a screen about to call the service: when it returns true,
// it also logs that the request is answered without contacting the service, which
// tells it apart from a timeout or an open circuit breaker.
func (a *arrServiceAvailability) blocks(url, key, screen string) bool {
	if !a.isDown(url, key) {
		return false
	}
	logger.AppLogger().WithFields(map[string]interface{}{
		"service": a.name,
		"screen":  screen,
	}).Warn("request not sent: service marked down by availability probe")
	return true
}

// probe checks the service once and records the outcome, logging only the
// changes between up and down, and a failure with a new URL or key. A service
// without URL or key is not contacted.
func (a *arrServiceAvailability) probe(ctx context.Context, url, key string, client func() arrPinger) {
	if url == "" || key == "" {
		a.record("", nil)
		return
	}

	probeCtx, cancel := context.WithTimeout(ctx, arrProbeBudget)
	defer cancel()
	err := client().Ping(probeCtx)
	if ctx.Err() != nil {
		return // shutting down: the failure says nothing about the service
	}
	a.record(url+"\x00"+key, err)
}

func (a *arrServiceAvailability) record(fingerprint string, err error) {
	a.mu.Lock()
	wasDown := a.down
	changed := a.fingerprint != fingerprint
	a.fingerprint = fingerprint
	a.down = err != nil
	a.mu.Unlock()

	log := logger.AppLogger()
	switch {
	case err != nil && (!wasDown || changed):
		log.WithFields(map[string]interface{}{
			"service": a.name,
			"error":   err.Error(),
		}).Warn("availability probe: service is down")
	case err == nil && wasDown && fingerprint != "":
		log.WithFields(map[string]interface{}{
			"service": a.name,
		}).Info("availability probe: service is up again")
	}
}

// arrAvailability probes Radarr and Sonarr in the background so that screens do
// not wait on a service already known to be down. It is independent of the
// circuit breakers: it neither reads nor changes them.
type arrAvailability struct {
	radarr arrServiceAvailability
	sonarr arrServiceAvailability

	mu      sync.Mutex
	stopped bool
	cancel  context.CancelFunc
	wg      sync.WaitGroup
}

func newArrAvailability() *arrAvailability {
	return &arrAvailability{
		radarr: arrServiceAvailability{name: "radarr"},
		sonarr: arrServiceAvailability{name: "sonarr"},
	}
}

// probeRadarr probes Radarr with the current settings.
func (a *arrAvailability) probeRadarr(ctx context.Context) {
	cfg := settings.Effective()
	a.radarr.probe(ctx, cfg.Radarr.URL, cfg.Radarr.APIKey, func() arrPinger {
		return radarr.New(radarr.Config{BaseURL: cfg.Radarr.URL, APIKey: cfg.Radarr.APIKey, Timeout: arrProbeBudget})
	})
}

// probeSonarr probes Sonarr with the current settings.
func (a *arrAvailability) probeSonarr(ctx context.Context) {
	cfg := settings.Effective()
	a.sonarr.probe(ctx, cfg.Sonarr.URL, cfg.Sonarr.APIKey, func() arrPinger {
		return sonarr.New(sonarr.Config{BaseURL: cfg.Sonarr.URL, APIKey: cfg.Sonarr.APIKey, Timeout: arrProbeBudget})
	})
}

// start probes each service immediately and then every arrProbeInterval, each in
// its own goroutine so a hanging one does not delay the other. It does nothing
// when already started or stopped.
func (a *arrAvailability) start() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.stopped || a.cancel != nil {
		return
	}

	ctx, cancel := context.WithCancel(context.Background())
	a.cancel = cancel
	interval := arrProbeInterval
	for _, probe := range []func(context.Context){a.probeRadarr, a.probeSonarr} {
		a.wg.Add(1)
		go func() {
			defer a.wg.Done()
			ticker := time.NewTicker(interval)
			defer ticker.Stop()
			for {
				probe(ctx)
				select {
				case <-ctx.Done():
					return
				case <-ticker.C:
				}
			}
		}()
	}
}

// stop cancels the probes and waits for their goroutines to end.
func (a *arrAvailability) stop() {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.stopped = true
	if a.cancel != nil {
		a.cancel()
		a.wg.Wait()
	}
}
