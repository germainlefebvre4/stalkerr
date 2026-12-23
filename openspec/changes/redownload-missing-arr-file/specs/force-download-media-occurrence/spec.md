# Spec Delta

## ADDED Requirements

### Requirement: A lost file can be downloaded again from Arr-Suite
When an occurrence opened from the Arr-Suite tab is `downloaded` and Radarr/Sonarr has no file for its movie or episode, the details panel SHALL offer the forced-download action and SHALL say which service has no file.

#### Scenario: Downloaded episode absent from Sonarr
- **WHEN** a user opens, from Arr-Suite, a `downloaded` occurrence of an episode Sonarr reports no file for
- **THEN** the panel SHALL offer "Force download" and SHALL state that Sonarr has no file

#### Scenario: Downloaded movie present in Radarr
- **WHEN** a user opens a `downloaded` occurrence of a movie Radarr has a file for
- **THEN** the panel SHALL NOT offer the forced-download action

## MODIFIED Requirements

### Requirement: Forced download is refused for ineligible occurrences
The system SHALL refuse a forced-download request, returning a clear error and performing no side effect, when any of the following holds for the target occurrence:
- it is not matched to a movie or TV show,
- its own state already reflects a completed download and Radarr/Sonarr has a file for that movie or episode,
- a download for that exact occurrence is already in progress.

#### Scenario: Occurrence not matched to a movie or TV show
- **WHEN** a forced-download request targets an occurrence with no associated movie or TV show
- **THEN** the system SHALL refuse the request without contacting Radarr/Sonarr or creating any download record

#### Scenario: Occurrence already downloaded
- **WHEN** a forced-download request targets an occurrence whose own state is already "downloaded" and the live check reports that Radarr/Sonarr has a file for that movie or episode
- **THEN** the system SHALL refuse the request and SHALL NOT re-download or re-create its file

#### Scenario: Downloaded occurrence whose file is missing from Radarr/Sonarr
- **WHEN** a forced-download request targets an occurrence whose own state is "downloaded" and the live check reports that Radarr/Sonarr has no file for that movie or episode
- **THEN** the system SHALL accept the request (subject to the other eligibility rules), SHALL return the occurrence to its pre-download state with no download date, and SHALL return its download record, when it has one, to `pending` with the finished transfer's progress cleared

#### Scenario: Occurrence already downloading
- **WHEN** a forced-download request targets an occurrence for which a download is already in progress
- **THEN** the system SHALL refuse the duplicate request rather than starting a second concurrent download of the same occurrence

### Requirement: Re-forcing a cancelled occurrence reactivates it
When a forced-download request targets an occurrence whose download record or own state is `cancelled` and that is otherwise eligible, the system SHALL reactivate it rather than accept the request as a no-op. Reactivation SHALL return the download record to `pending` with its retry count reset and any recorded error and lock cleared, and SHALL return the occurrence to a state eligible for transfer.

#### Scenario: Re-forcing an occurrence cancelled by the scheduler
- **WHEN** a forced-download request targets an occurrence whose download record is `cancelled` because another occurrence of the same movie was already downloaded
- **THEN** the system SHALL set that record back to `pending` with retry count 0 and no error, SHALL set the occurrence back to its pre-download state, and SHALL acknowledge the request

#### Scenario: Re-forcing an occurrence cancelled by the user
- **WHEN** a forced-download request targets an occurrence the user previously cancelled
- **THEN** the system SHALL reactivate it exactly as for a scheduler-cancelled occurrence, since the explicit force expresses the user's new intent

#### Scenario: Reactivated download is visible in the active downloads listing
- **WHEN** a cancelled occurrence has been reactivated by a forced-download request
- **THEN** its download record SHALL appear in the downloads listing's default (active) view as `pending`

#### Scenario: Re-forcing an already-downloaded occurrence is still refused
- **WHEN** a forced-download request targets an occurrence whose own state is `downloaded` and whose movie or episode still has a file in Radarr/Sonarr
- **THEN** the system SHALL refuse the request and SHALL NOT reactivate or re-create anything
