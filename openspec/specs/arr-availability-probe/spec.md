# arr-availability-probe Specification

## Purpose

Keeps track of whether the Radarr and Sonarr instances are up, so that screens do not make the user wait on a service already known to be down.

## Requirements

### Requirement: Radarr and Sonarr availability is probed in the background
The API server SHALL check the health endpoint of each configured Radarr and Sonarr instance when it starts and then every 30 seconds, whether or not anyone is using the application. The check SHALL be a read request and SHALL give up after 5 seconds. A service without URL or API key SHALL NOT be contacted.

#### Scenario: Probe at startup
- **WHEN** the API server starts with Radarr and Sonarr configured
- **THEN** each SHALL be probed without waiting for the first 30 seconds to elapse

#### Scenario: No user activity
- **WHEN** no request reaches the API server for several minutes
- **THEN** each configured service SHALL still be probed every 30 seconds

#### Scenario: Service not configured
- **WHEN** Sonarr has no URL or API key
- **THEN** no probe SHALL be sent to Sonarr

#### Scenario: One service does not delay the other
- **WHEN** Radarr does not answer its probe
- **THEN** the probe of Sonarr SHALL NOT be delayed by it

### Requirement: The probe outcome decides whether a service is down
A service SHALL be considered down when its last probe could not connect, did not answer within 5 seconds, or answered with a 5xx status. It SHALL be considered up after any other answer. Each probe SHALL replace the previous outcome.

#### Scenario: Health endpoint reports an error
- **WHEN** Radarr answers the probe with status 500
- **THEN** Radarr SHALL be considered down

#### Scenario: No answer
- **WHEN** Radarr accepts the connection but does not answer within 5 seconds
- **THEN** Radarr SHALL be considered down

#### Scenario: Connection refused
- **WHEN** nothing listens at the Radarr URL
- **THEN** Radarr SHALL be considered down

#### Scenario: Request rejected
- **WHEN** the probe is answered with status 401 or 404
- **THEN** the service SHALL be considered up, so that screens call it and report its real error

#### Scenario: Recovery
- **WHEN** a service considered down answers a later probe successfully
- **THEN** it SHALL be considered up and screens SHALL call it again

### Requirement: Screens answer immediately for a down service
The Radarr and Sonarr listing, item detail and monitoring stats endpoints SHALL NOT send any request to a service considered down, and SHALL answer at once as they do when that service is unreachable. The state of one service SHALL NOT affect the other. The Suggestions endpoint is covered by `media-suggestions-api`.

#### Scenario: Listing while down
- **WHEN** Radarr is considered down and the Radarr movie listing is requested
- **THEN** the response SHALL be the upstream-unavailable error, without any request to Radarr

#### Scenario: Item detail while down
- **WHEN** Sonarr is considered down and the episodes of a series are requested
- **THEN** the response SHALL be the upstream-unavailable error, without any request to Sonarr

#### Scenario: Stats with one service down
- **WHEN** Radarr is considered down, Sonarr is up, and the monitoring stats are requested
- **THEN** the Radarr section SHALL be reported as unreachable without waiting, and the Sonarr section SHALL be computed normally

### Requirement: Unknown availability changes nothing
Until a service has been probed with its current URL and API key, screens SHALL call it as if it were up.

#### Scenario: Request before the first probe answers
- **WHEN** a listing is requested before the first probe of that service has completed
- **THEN** the service SHALL be called as usual

#### Scenario: Settings changed
- **WHEN** the URL or API key of a service considered down is changed
- **THEN** screens SHALL call the service with the new settings until it has been probed with them

### Requirement: User actions and connectivity tests are not gated
Forced download, path resync, duplicate handling, the on-demand connectivity test and the system status check SHALL contact Radarr and Sonarr as before, whatever the probe outcome.

#### Scenario: Forced download while considered down
- **WHEN** Radarr is considered down and the user forces a download that needs a Radarr lookup
- **THEN** the lookup SHALL be attempted

#### Scenario: Connectivity test while considered down
- **WHEN** a service is considered down and the user tests its connection
- **THEN** a live check SHALL be made

### Requirement: Down services are identifiable in the logs
The system SHALL log each change of a service between up and down with the cause of the probe failure, and SHALL also log a failed probe made with a changed URL or API key. A screen request answered without contacting a down service SHALL be distinguishable in the logs from a timeout and from an open circuit breaker.

#### Scenario: Service goes down
- **WHEN** a service that was up fails a probe
- **THEN** one log entry SHALL record the change and its cause

#### Scenario: Service stays down
- **WHEN** later probes of the same service keep failing
- **THEN** no further change entry SHALL be logged

#### Scenario: New settings also fail
- **WHEN** the URL or API key of a service considered down is changed and the next probe fails
- **THEN** one log entry SHALL record that failure and its cause
