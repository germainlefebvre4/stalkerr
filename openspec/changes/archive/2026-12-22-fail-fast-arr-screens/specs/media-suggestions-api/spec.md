# Spec Delta

## MODIFIED Requirements

### Requirement: Library Snapshot
The Radarr and Sonarr libraries SHALL be read through a snapshot reused for up to 10 minutes, refreshed by at most one concurrent call per service, and SHALL NOT be fetched once per request or per candidate. Only read requests SHALL be sent to Radarr and Sonarr. When a read is needed for a service considered down by `arr-availability-probe`, it SHALL NOT be attempted.

#### Scenario: Several requests in a short time
- **WHEN** the zone and the list are requested within the same 10 minutes
- **THEN** Radarr and Sonarr SHALL each receive at most one library request in total

#### Scenario: Concurrent requests with an expired snapshot
- **WHEN** two requests arrive at the same time and the snapshot has expired
- **THEN** each configured service SHALL receive a single library request

#### Scenario: Service down and no valid snapshot
- **WHEN** Radarr is considered down and its snapshot is missing or expired
- **THEN** the response SHALL be served without waiting for Radarr, with `library.radarr` as `unavailable`, and no library request SHALL be sent to it

#### Scenario: Service down while the snapshot is still valid
- **WHEN** Radarr is considered down and its library was read less than 10 minutes ago
- **THEN** that snapshot SHALL still be used and `library.radarr` SHALL be `applied`

#### Scenario: Read resumes after recovery
- **WHEN** a read was skipped because a service was down, and the service is now considered up
- **THEN** the next request SHALL read its library

### Requirement: Library Status Report
Every response SHALL carry a `library` object with one status for each of `radarr` and `sonarr`: `applied` when the library was read and used, `not_configured` when the service has no URL or key configured (nothing is excluded for it and this is not an error), and `unavailable` when it is configured but could not be read (failure, timeout, or service considered down).

#### Scenario: Sonarr not configured
- **WHEN** no Sonarr URL or key is configured
- **THEN** `library.sonarr` SHALL be `not_configured` and no error SHALL be reported

#### Scenario: Both libraries read
- **WHEN** both services answer
- **THEN** both statuses SHALL be `applied`
