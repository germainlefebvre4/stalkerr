# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: List entries carry the matched title's poster`
- TO: `### Requirement: List entries carry the title's poster`

## MODIFIED Requirements

### Requirement: List entries carry the title's poster
Each entry of the Radarr movies listing and the Sonarr series listing SHALL carry `poster_path`, a TMDB poster path: the one stored for the matched local movie, or for a matched monitored episode of the series. A movie with no stored poster SHALL take the TMDB poster Radarr reports for it. The field SHALL be omitted when neither source gives one. Providing it SHALL NOT add upstream calls.

#### Scenario: Matched title with a poster
- **WHEN** a listed movie or series is matched and a poster is stored for it
- **THEN** its entry SHALL include that stored `poster_path`, even when Radarr reports a different poster

#### Scenario: Unmatched movie with a Radarr poster
- **WHEN** a listed movie has no playlist match and Radarr reports a TMDB poster for it
- **THEN** its entry SHALL include the `poster_path` of that poster

#### Scenario: Matched movie without a stored poster
- **WHEN** a listed movie is matched, no poster is stored for it, and Radarr reports a TMDB poster
- **THEN** its entry SHALL include the `poster_path` of the Radarr poster

#### Scenario: Radarr poster from another host
- **WHEN** a movie has no stored poster and the poster Radarr reports is absent or not served by TMDB's image host
- **THEN** its entry SHALL omit `poster_path`

#### Scenario: Unmatched title
- **WHEN** a listed series has no matched monitored episode, or an unmatched movie has no TMDB poster in Radarr
- **THEN** its entry SHALL omit `poster_path`

## ADDED Requirements

### Requirement: Series entries carry the TVDB ID
Each entry of the Sonarr series listing SHALL carry `tvdb_id`, the series' TVDB identifier as reported by Sonarr. The field SHALL be omitted when Sonarr reports none.

#### Scenario: Series with a TVDB ID
- **WHEN** a listed series has a TVDB identifier in Sonarr
- **THEN** its entry SHALL include it as `tvdb_id`

### Requirement: Series poster lookup by TVDB ID
The system SHALL expose `GET /api/v1/posters/series/{tvdbId}`, which redirects to the series' poster on TMDB's image host. It SHALL use a poster stored in the local database for that TVDB ID first, and look the series up on TMDB only when there is none. It SHALL NOT call Sonarr, and SHALL NOT expose any API key to the client.

#### Scenario: Poster stored locally
- **WHEN** the local database holds a poster for an episode of that TVDB ID
- **THEN** the response SHALL redirect to that poster without calling TMDB, whether or not a TMDB key is configured

#### Scenario: Poster found on TMDB
- **WHEN** no poster is stored, TMDB is configured, and TMDB knows a poster for that TVDB ID
- **THEN** the response SHALL redirect to that poster

#### Scenario: No poster exists
- **WHEN** no poster is stored and TMDB knows no series or no poster for that TVDB ID
- **THEN** the endpoint SHALL answer 404

#### Scenario: TMDB not configured
- **WHEN** no poster is stored and TMDB is disabled or has no API key
- **THEN** the endpoint SHALL answer 404

#### Scenario: TMDB lookup fails
- **WHEN** the TMDB lookup fails
- **THEN** the endpoint SHALL answer 502, and a later request SHALL try the lookup again

#### Scenario: Invalid identifier
- **WHEN** `tvdbId` is not a positive integer
- **THEN** the endpoint SHALL answer 400 without calling TMDB

### Requirement: Series poster lookups are cached
The system SHALL reuse a successful TMDB answer for a TVDB ID, including "no poster", for the life of the server process without calling TMDB again. It SHALL NOT persist the answer. A browser SHALL be allowed to cache a successful redirect for one day, and SHALL NOT cache an error answer. This cache holds TMDB lookups, not Radarr or Sonarr monitoring results.

#### Scenario: Repeated lookup
- **WHEN** the same TVDB ID is requested a second time from the same server process
- **THEN** the system SHALL answer without a new TMDB request

#### Scenario: Cache headers
- **WHEN** the endpoint answers
- **THEN** a redirect SHALL be cacheable by the browser for one day, and a 404 or 502 SHALL be marked as not cacheable
