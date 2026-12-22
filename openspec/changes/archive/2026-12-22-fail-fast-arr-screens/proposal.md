# Proposal

## Why

When Radarr or Sonarr is unhealthy, every screen that queries them makes the user wait for a full upstream timeout: 10 s on Suggestions, 30 s on the Radarr listing and on the monitoring stats (up to 60 s by design when both services hang). Each request rediscovers the outage on its own, and this can happen in production as well as locally.

## What Changes

- The API server probes each configured Radarr and Sonarr instance in the background, every 30 seconds, including when nobody is using the application.
- A service the probe found down is not called by the screens: Radarr and Sonarr listings, item details, monitoring stats and Suggestions answer immediately, with the same errors and statuses as when the service is unreachable today.
- Actions the user triggers (forced download, path resync, duplicate handling) and the connectivity test keep calling the service as they do today.
- Timeouts, circuit breaker thresholds, API payloads and the frontend are unchanged.

Behaviour change to be aware of: an instance whose health endpoint does not answer within 5 seconds is treated as down, even if it could still have served a catalogue within the 30 second monitoring budget.

## Capabilities

### New Capabilities
- `arr-availability-probe`: background knowledge of whether Radarr and Sonarr are up, and how screens use it to answer without waiting.

### Modified Capabilities
- `radarr-sonarr-resilience`: the availability probe becomes a second call that does not go through the circuit breaker.
- `media-suggestions-api`: no library read is attempted for a service known to be down, and `unavailable` covers that case.
- `radarr-sonarr-monitoring-api`: the slow-response budgets apply only to services not known to be down.

## Impact

- **Code**: `internal/api` (server start and shutdown, monitoring handlers, suggestions library snapshot, new availability monitor), `internal/external/radarr` and `internal/external/sonarr` (health check call).
- **Upstream traffic**: one small `GET /ping` per configured service every 30 seconds, which will show in Radarr and Sonarr access logs.
- **API**: no change to routes, payloads or error codes.
- **Documentation**: `README.md`, Radarr / Sonarr configuration section.
