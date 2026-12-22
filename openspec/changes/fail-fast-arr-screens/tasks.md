# Tasks

## 1. Health check call

- [x] 1.1 Verify that `GET /ping` answers 200 on a healthy Radarr and a healthy Sonarr, with and without a URL base (both local instances currently answer 500); record the observed statuses in design.md, and stop to revisit the design if a healthy instance does not answer 2xx
- [x] 1.2 Add `Ping` to the Radarr client (no retry, no circuit breaker); verify with tests that 200, 401 and 404 succeed, that 500, a refused connection and a timeout fail, and that the breaker state is unchanged
- [x] 1.3 Add `Ping` to the Sonarr client; verify with the same test cases

## 2. Availability monitor

- [x] 2.1 Implement the monitor in `internal/api` (per-service fingerprint and outcome, unknown until probed, unconfigured services skipped); verify with unit tests covering down, recovery, unknown, a changed URL or key, and one hanging service not delaying the other
- [x] 2.2 Start it from `Server.Run` with an immediate first probe and stop it from `Server.Shutdown`; verify with a test that `NewServer` alone sends nothing and that shutdown ends the goroutines
- [x] 2.3 Log changes between up and down with the probe error, once per change; verify with a test that repeated failures log a single entry

## 3. Screens

- [x] 3.1 Gate the Radarr movie list and movie detail; verify with tests that a down Radarr yields `radarr_unreachable` with no upstream request and a distinct log cause
- [x] 3.2 Gate the Sonarr series list and series episodes; verify with the same kind of tests
- [x] 3.3 Gate each section of the monitoring stats; verify with a test that one down service is reported unreachable while the other is computed
- [x] 3.4 Gate the suggestions library read after the snapshot lookup, without storing a skipped read; verify with tests for a down service with no snapshot, with a valid snapshot, and recovery on the next request
- [x] 3.5 Verify with tests that forced download, path resync, duplicate handling, the connectivity test and system status still call a service considered down

## 4. Documentation and integration

- [x] 4.1 Document the probe (endpoint, 30 s interval, effect on the screens) in the Radarr / Sonarr configuration section of `README.md`, and verify it matches the implemented constants
- [x] 4.2 Run `go test ./...` and verify it passes
- [x] 4.3 With Radarr and Sonarr unhealthy, wait for one probe, then time `/suggestions`, `/radarr/movies`, `/sonarr/series` and `/radarr-sonarr/stats` through the running server and verify each answers in under 1 s; restore the services and verify they are used again within one probe interval
