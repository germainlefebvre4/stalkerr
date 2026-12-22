# Spec Delta

## MODIFIED Requirements

### Requirement: Monitoring endpoints tolerate slow Radarr and Sonarr responses
The Radarr/Sonarr monitoring endpoints (movie and series listings, per-item match detail, and stats) SHALL allow each live upstream call up to 30 seconds to complete, and the stats endpoint SHALL allow up to 60 seconds overall, since it queries both services under one budget. These budgets SHALL be independent of the shorter fail-fast budget used by forced-download and other single-lookup checks. They apply to the calls that are made: a service considered down by `arr-availability-probe` is not called.

#### Scenario: Upstream answers slower than the fail-fast budget
- **WHEN** Radarr or Sonarr is not considered down and takes longer than 10 seconds but less than 30 seconds to return its catalog
- **THEN** the listing endpoint SHALL return the normal successful response instead of an upstream-unavailable error

#### Scenario: Upstream exceeds the monitoring budget
- **WHEN** Radarr or Sonarr does not answer within 30 seconds
- **THEN** the listing endpoint SHALL return the same upstream-unavailable error as for any other connectivity failure

#### Scenario: Stats combine both services within one budget
- **WHEN** the stats endpoint queries Radarr and then Sonarr and the two calls together take longer than 30 seconds but less than 60 seconds
- **THEN** the endpoint SHALL return both sections normally rather than reporting the second service as unreachable

#### Scenario: Fail-fast checks keep their shorter budget
- **WHEN** a forced download, resync, or duplicate-handling check performs its live Radarr/Sonarr lookup
- **THEN** it SHALL still give up after the shorter fail-fast budget, unaffected by the monitoring endpoints' budgets

#### Scenario: Server does not cut off a slow successful response
- **WHEN** a monitoring endpoint takes longer than 15 seconds to finish within its allowed budget
- **THEN** the HTTP server SHALL still deliver the completed response to the client
