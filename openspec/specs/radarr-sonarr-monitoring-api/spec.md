# radarr-sonarr-monitoring-api Specification

## Purpose

Expose read-only, on-demand backend endpoints that report Radarr's and Sonarr's currently monitored movies/series together with whether the local M3U playlist already has a matching entry for each, without persisting any new data or running any background sync.

## Requirements

### Requirement: List Radarr monitored movies with playlist match status
The system SHALL expose a paginated endpoint that lists Radarr movies matching the requested status filter (see "Optional monitored-status filter for both listing endpoints") and file filter (see "Optional file filter for both listing endpoints"), each annotated with whether a matching entry exists in the local playlist database, with Radarr's own `monitored` state, and with its `file_state`. When no status filter is supplied, the endpoint SHALL list only movies currently monitored in Radarr, exactly as it did before the status filter existed.

#### Scenario: Monitored movie with a playlist match
- **WHEN** a Radarr-monitored movie's TVDB ID, TMDB ID, or fuzzy title+year matches a local `Movie` record
- **THEN** the response entry for that movie SHALL report a matched status referencing the local record

#### Scenario: Monitored movie with no playlist match
- **WHEN** a Radarr-monitored movie matches no local `Movie` record by TVDB ID, TMDB ID, or fuzzy title+year
- **THEN** the response entry for that movie SHALL report an unmatched status, and the request SHALL still succeed (HTTP 200) for the remaining entries

#### Scenario: Match status is independent of playlist pipeline state
- **WHEN** a matched movie's only playlist occurrences are already in the `downloaded` state
- **THEN** the movie SHALL still report a matched status (matching is not restricted to occurrences in `processed`/`failed` state)

#### Scenario: No status filter supplied preserves today's behavior
- **WHEN** a Radarr movies listing request omits the status filter
- **THEN** the endpoint SHALL return only movies currently monitored in Radarr, identical in scope to its behavior before this capability's status filter existed

#### Scenario: Entry reports no missing flag
- **WHEN** a Radarr movie entry is returned
- **THEN** it SHALL report `monitored` and `file_state` and SHALL NOT report a separate `missing` flag

### Requirement: Optional search parameter filters both listing endpoints by title
The Radarr movies listing endpoint and the Sonarr series listing endpoint SHALL each accept an optional `search` query parameter that filters the monitored catalog to entries whose title case-insensitively contains the given term, applied before pagination.

#### Scenario: Search term filters the full catalog before pagination
- **WHEN** a listing request includes a `search` term
- **THEN** the endpoint SHALL filter the full monitored catalog by title (case-insensitive substring match) before slicing the requested page, and `total` SHALL reflect the filtered count

#### Scenario: No search term supplied
- **WHEN** a listing request omits `search` (or supplies an empty value)
- **THEN** the endpoint SHALL behave exactly as it does today, unfiltered

#### Scenario: Search term matches nothing
- **WHEN** a `search` term matches no entry in the monitored catalog
- **THEN** the endpoint SHALL return HTTP 200 with an empty `data` array and `total` of 0, not an error

### Requirement: Optional match-status filter for both listing endpoints
The Radarr movies listing endpoint and the Sonarr series listing endpoint SHALL each accept an optional match-status filter parameter with the value `matched`, `no_match`, or absent (no filtering), applied to the full monitored catalog before pagination. For Sonarr, a series SHALL be considered `matched` when at least one of its monitored episodes has a playlist match, and `no_match` when none do, independent of the partial matched/monitored ratio already reported.

#### Scenario: Radarr filter=matched
- **WHEN** a Radarr listing request sets the match-status filter to `matched`
- **THEN** the response SHALL include only monitored movies with a playlist match

#### Scenario: Radarr filter=no_match
- **WHEN** a Radarr listing request sets the match-status filter to `no_match`
- **THEN** the response SHALL include only monitored movies with no playlist match

#### Scenario: Sonarr filter=matched
- **WHEN** a Sonarr listing request sets the match-status filter to `matched`
- **THEN** the response SHALL include only monitored series with at least one matched monitored episode

#### Scenario: Sonarr filter=no_match
- **WHEN** a Sonarr listing request sets the match-status filter to `no_match`
- **THEN** the response SHALL include only monitored series with zero matched monitored episodes

#### Scenario: No filter supplied
- **WHEN** a listing request omits the match-status filter (or supplies no value)
- **THEN** the endpoint SHALL behave exactly as it does without this feature, returning both matched and unmatched entries

#### Scenario: Match-status filter combined with search
- **WHEN** a listing request supplies both a `search` term and a match-status filter
- **THEN** the endpoint SHALL apply both constraints together before pagination, returning only entries satisfying both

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

### Requirement: Occurrence count per Radarr movie and Sonarr series
Each entry in the Radarr movies listing and the Sonarr series listing SHALL include the total number of matching local playlist occurrences for that entry, counting every occurrence (including duplicates at different resolutions or qualities) rather than only distinct matched episodes or movies. This count SHALL be computed only for the entries in the requested page, following the same page-scoped cost model as match status for unfiltered requests.

#### Scenario: Matched movie with duplicate quality occurrences
- **WHEN** a matched Radarr movie has several playlist occurrences in different resolutions
- **THEN** its occurrence count SHALL equal the total number of those occurrences, not 1

#### Scenario: Unmatched movie has zero occurrences
- **WHEN** a Radarr movie has no playlist match
- **THEN** its occurrence count SHALL be 0

#### Scenario: Series occurrence count aggregates across monitored episodes
- **WHEN** a Sonarr series has multiple monitored episodes, each with its own playlist occurrences
- **THEN** the series' occurrence count SHALL be the sum of occurrences across all of its monitored episodes

#### Scenario: Series with no matched episodes has zero occurrences
- **WHEN** a Sonarr series has zero monitored episodes with a playlist match
- **THEN** its occurrence count SHALL be 0

### Requirement: Radarr full-catalog matched/unmatched movie stats
The system SHALL expose an endpoint reporting the total number of Radarr-monitored movies and how many of them have a matching local playlist entry, computed across the entire monitored catalog rather than a single page.

#### Scenario: Stats reflect the full monitored catalog
- **WHEN** the stats endpoint is called
- **THEN** it SHALL return the total monitored movie count and the matched count, both computed over every currently monitored movie, not just one page

#### Scenario: Matching stays local-only
- **WHEN** the stats endpoint computes the matched count
- **THEN** it SHALL determine match status using only the local playlist database (as the existing per-page match computation does), without additional live Radarr calls beyond fetching the monitored movie list

### Requirement: Sonarr monitored series total count without per-series fan-out
The system SHALL expose the total number of Sonarr-monitored series without fetching each series' episode list from Sonarr. This no-fan-out constraint applies only to the monitored total; the matched count reported alongside it is computed separately per the "Sonarr full-catalog matched series stats" requirement, which is explicitly permitted to consult and populate the Sonarr match-status cache.

#### Scenario: Total count avoids per-series episode fetches
- **WHEN** the Sonarr monitored-series total is requested
- **THEN** the system SHALL derive it from the monitored series listing alone, without issuing an additional Sonarr episode-list request per series

### Requirement: Sonarr full-catalog matched series stats via match-status cache
The system SHALL expose, alongside the Sonarr monitored-series total, the count of those monitored series with at least one matched monitored episode (as defined by the match-status filter's per-series matched/unmatched semantics), computed over the entire monitored catalog by consulting the Sonarr match-status cache.

#### Scenario: Stats reflect the full monitored catalog
- **WHEN** the stats endpoint is called
- **THEN** it SHALL return both the total monitored series count and the matched-series count, both computed over every currently monitored series, not just one page

#### Scenario: A series counts as matched with at least one matched episode
- **WHEN** the stats endpoint computes the matched-series count
- **THEN** a series SHALL count as matched when at least one of its monitored episodes has a playlist match, matching the semantics already used by the Séries match-status filter

#### Scenario: Episode fetch failure during stats computation
- **WHEN** fetching a monitored series' episodes from Sonarr fails while computing the matched-series count
- **THEN** the stats endpoint SHALL report the Sonarr section as unreachable (the same `sonarr_error` used elsewhere for Sonarr connectivity failures) rather than returning a partial or incorrect matched count, without affecting the Radarr section of the same response

### Requirement: List Sonarr monitored series with per-series playlist match aggregate
The system SHALL expose a paginated endpoint that lists Sonarr series matching the requested status filter (see "Optional monitored-status filter for both listing endpoints") and file filter (see "Optional file filter for both listing endpoints"), each annotated with an aggregate count of how many of its monitored episodes have a matching entry in the local playlist database (e.g. "8 of 12 monitored episodes matched"), with Sonarr's own `monitored` state, and with its `file_state` and episode counts (see "Series file state counts only aired episodes"). When no status filter is supplied, the endpoint SHALL list only series currently monitored in Sonarr, exactly as it did before the status filter existed.

#### Scenario: Series with partial playlist matches
- **WHEN** a Sonarr-monitored series has N monitored episodes and M of them (M <= N) have a matching local `TVShow` record
- **THEN** the response entry for that series SHALL report matched count M and monitored count N

#### Scenario: Series with no monitored episodes
- **WHEN** a Sonarr-monitored series has zero monitored episodes
- **THEN** the response entry SHALL report a matched count of 0 and a monitored count of 0, without error

#### Scenario: No status filter supplied preserves today's behavior
- **WHEN** a Sonarr series listing request omits the status filter
- **THEN** the endpoint SHALL return only series currently monitored in Sonarr, identical in scope to its behavior before this capability's status filter existed

#### Scenario: Entry reports no missing flag
- **WHEN** a Sonarr series entry is returned
- **THEN** it SHALL report `monitored`, `file_state` and the downloaded/aired episode counts, and SHALL NOT report a separate `missing` flag

### Requirement: Pagination is applied before match computation, except when filtering by match status
Both listing endpoints SHALL fetch the full lightweight Radarr/Sonarr listing first. When no match-status filter is requested, the endpoint SHALL compute playlist-match status only for the entries in the requested page, so that per-request cost (local DB lookups, and for Sonarr the per-series episode fetch from Sonarr) scales with the page size and not with the total catalog size. When a match-status filter is requested, the endpoint SHALL compute match status for the entire monitored catalog before filtering and paginating, so that the filtered `total` and each returned page are accurate.

#### Scenario: Large catalog, single page requested, no filter
- **WHEN** Radarr or Sonarr has a monitored catalog far larger than the requested page size and no match-status filter is requested
- **THEN** the endpoint SHALL perform match computation only for the entries belonging to the requested page, not the entire catalog

#### Scenario: Page size bounds Sonarr per-series episode fetches when unfiltered
- **WHEN** a page of `limit` series is requested from the Sonarr listing endpoint with no match-status filter
- **THEN** the endpoint SHALL issue at most `limit` additional Sonarr episode-list requests to compute the aggregates for that page

#### Scenario: Default and maximum page size
- **WHEN** no `limit` is supplied
- **THEN** the endpoint SHALL apply a bounded default page size
- **WHEN** a `limit` larger than the endpoint's maximum allowed page size is supplied
- **THEN** the endpoint SHALL clamp it to that maximum rather than computing matches for an unbounded number of entries

#### Scenario: Filtered request computes match status for the full catalog before pagination
- **WHEN** a listing request includes a match-status filter
- **THEN** the endpoint SHALL compute match status for every entry in the monitored catalog before applying the filter and slicing the requested page, so `total` reflects the filtered count

#### Scenario: Filtered Radarr request stays local-only
- **WHEN** the Radarr movies listing endpoint computes match status for the full catalog to satisfy a match-status filter
- **THEN** it SHALL determine match status using only the local playlist database, without additional live Radarr calls beyond fetching the monitored movie list

#### Scenario: Filtered Sonarr request relies on the match-status cache
- **WHEN** the Sonarr series listing endpoint computes match status for the full catalog to satisfy a match-status filter
- **THEN** it SHALL use the Sonarr match-status cache (see "Sonarr match-status cache backs the match-status filter") rather than fetching every monitored series' episodes from Sonarr on every filtered request

### Requirement: Matched playlist occurrences detail for a single monitored item
The system SHALL expose an endpoint returning, for a single Radarr-matched movie or Sonarr-matched series+episode, the full list of matching local playlist occurrences (at least resolution and pipeline state per occurrence), regardless of each occurrence's pipeline state.

#### Scenario: Matched movie with multiple quality occurrences
- **WHEN** a matched movie has several playlist occurrences in different resolutions and states (including `downloaded`)
- **THEN** the detail response SHALL list every occurrence with its resolution and state

#### Scenario: Matched item with no playlist occurrences
- **WHEN** a local `Movie`/`TVShow` record matches the requested item but has no associated playlist occurrences
- **THEN** the detail response SHALL return an empty occurrence list rather than an error

#### Scenario: Requested item has no local match at all
- **WHEN** the requested Radarr movie or Sonarr series+episode has no corresponding local `Movie`/`TVShow` record
- **THEN** the detail response SHALL indicate no match found, distinct from "matched but no occurrences"

### Requirement: Sonarr series episode list includes each episode's monitored and file-presence state
The endpoint that returns a Sonarr series' full per-episode list (used to render that series' per-episode breakdown) SHALL include, for each episode, whether it is monitored in Sonarr and its `file_state`, in addition to the existing local-playlist match detail.

#### Scenario: Episode fields reflect Sonarr's own state
- **WHEN** the per-episode list for a Sonarr series is requested
- **THEN** each episode entry SHALL report Sonarr's own `monitored` value and a `file_state` derived from whether Sonarr has a file for it, independent of and in addition to that episode's local-playlist match status

#### Scenario: Missing episode is derivable from the response
- **WHEN** an episode is monitored in Sonarr but Sonarr has no file for it
- **THEN** the episode entry SHALL report `monitored` true and `file_state` `none`, which is sufficient for a client to treat it as missing without an additional request

### Requirement: Each upstream service's availability is reported independently
A failure to reach Radarr SHALL NOT affect the Sonarr listing endpoint's ability to serve a response, and vice versa, since the two run as independent endpoints.

#### Scenario: Radarr unreachable, Sonarr reachable
- **WHEN** Radarr does not respond or errors, and Sonarr is configured and reachable
- **THEN** the Radarr listing endpoint SHALL return an error response distinguishing "upstream unavailable" from other error causes, while the Sonarr listing endpoint remains unaffected and continues to serve results

#### Scenario: Service not configured
- **WHEN** Radarr or Sonarr has no URL/API key configured
- **THEN** the corresponding listing endpoint SHALL return a response indicating the service is not configured, distinguishable from an upstream connectivity failure

### Requirement: No caching or persistence of monitoring results, except the Sonarr match-status filter cache
Results SHALL be computed fresh on every request to these endpoints; the system SHALL NOT persist Radarr/Sonarr monitored items, occurrence counts, or Radarr match status between requests. The sole exception is an in-memory, per-process cache of each Sonarr-monitored series' matched/unmatched status, used to serve the match-status filter and the Sonarr full-catalog matched-count stat without a full per-series episode fan-out on every request once warm.

#### Scenario: Repeated request after upstream state changes
- **WHEN** the same listing endpoint is called twice, and Radarr/Sonarr's monitored catalog changed between the two calls
- **THEN** the second response SHALL reflect the updated catalog without requiring any cache invalidation step, except for Sonarr matched/unmatched status as covered by the match-status cache requirement

### Requirement: Sonarr match-status cache backs the match-status filter
The system SHALL maintain an in-memory, per-process cache mapping each Sonarr-monitored series to its matched/unmatched status (as defined by the match-status filter requirement), shared by the match-status filter and the Sonarr full-catalog matched-count stats endpoint, populated lazily and invalidated only by the existing manual refresh action for the Séries section - never by a background timer or scheduled job.

#### Scenario: Cache miss on first filtered request
- **WHEN** a match-status-filtered Sonarr listing request is made and a monitored series has no cached status (or its cached status was invalidated)
- **THEN** the system SHALL compute that series' matched/unmatched status by fetching its episodes from Sonarr, store the result in the cache, and use it to satisfy the filter

#### Scenario: Cache hit on subsequent filtered requests
- **WHEN** a match-status-filtered Sonarr listing request is made for a series whose status is already cached
- **THEN** the system SHALL use the cached status without an additional Sonarr episode-list fetch for that series

#### Scenario: Stats endpoint populates the cache on a cold start
- **WHEN** the Sonarr full-catalog matched-count stat is requested and one or more monitored series have no cached status
- **THEN** the system SHALL compute those series' matched/unmatched status by fetching their episodes from Sonarr, store each result in the cache, and use it to compute the matched count

#### Scenario: Stats endpoint reuses a warm cache
- **WHEN** the Sonarr full-catalog matched-count stat is requested and every monitored series already has a cached status
- **THEN** the system SHALL compute the matched count entirely from the cache, without issuing any additional Sonarr episode-list requests

#### Scenario: Manual refresh invalidates the cache
- **WHEN** the user triggers the Séries section's manual refresh action
- **THEN** the cached matched/unmatched status for affected series SHALL be invalidated so the next filtered request recomputes it

#### Scenario: No background refresh of the cache
- **WHEN** time passes with the application running and no manual refresh is triggered
- **THEN** the system SHALL NOT recompute or expire cached entries on its own

#### Scenario: Cache is process-local and not persisted
- **WHEN** the backend process restarts
- **THEN** the cache SHALL start empty; cached status SHALL NOT be persisted to the database or any external store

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

### Requirement: Upstream fetch failures are logged with their cause
When a monitoring listing endpoint cannot fetch the Radarr movie catalog or the Sonarr series catalog, the system SHALL write a log entry that includes the underlying error, so an operator can distinguish a timeout, a refused connection, and an open circuit breaker. The client-facing error response SHALL stay the generic upstream-unavailable response.

#### Scenario: Catalog fetch times out
- **WHEN** the Radarr or Sonarr catalog fetch for a listing request fails because the upstream did not answer in time
- **THEN** a log entry SHALL record the failure together with its underlying error, and the client SHALL still receive the generic upstream-unavailable response

#### Scenario: Catalog fetch rejected by an open circuit
- **WHEN** the catalog fetch fails because the service's circuit breaker is open
- **THEN** the log entry SHALL make that cause identifiable, distinct from a timeout

### Requirement: File state is exposed as an axis independent of monitored state
Every Radarr movie entry, Sonarr series entry, and Sonarr episode entry returned by the monitoring endpoints SHALL carry a `file_state` of `downloaded`, `partial`, or `none`, independent of its `monitored` flag. For movies and episodes it is `downloaded` when Radarr/Sonarr has a file and `none` otherwise (`partial` never applies). For series it is derived from downloaded vs. expected episodes (see "Series file state counts only aired episodes").

#### Scenario: Movie with a file
- **WHEN** Radarr reports a movie with `hasFile` true
- **THEN** its entry SHALL report `file_state` `downloaded`, whether the movie is monitored or not

#### Scenario: Movie without a file
- **WHEN** Radarr reports a movie with `hasFile` false
- **THEN** its entry SHALL report `file_state` `none`, and SHALL NOT report `partial`

#### Scenario: Episode file state
- **WHEN** the per-episode list of a Sonarr series is requested
- **THEN** each episode entry SHALL report `file_state` `downloaded` when Sonarr has a file for it and `none` otherwise, independent of its `monitored` flag

#### Scenario: Unmonitored item that has its file
- **WHEN** an unmonitored movie or series has all its files on disk
- **THEN** its entry SHALL report `monitored` false and `file_state` `downloaded`

### Requirement: Series file state counts only aired episodes
A Sonarr series entry's `file_state` SHALL be `downloaded` when every episode that has already aired has a file, `none` when no episode has a file, and `partial` otherwise. Episodes that have not aired yet SHALL NOT count against the series. The entry SHALL also expose the number of downloaded episodes and the number of aired episodes so a client can display a ratio.

#### Scenario: Continuing series with all aired episodes downloaded
- **WHEN** a series has aired episodes all present on disk and further episodes not yet aired
- **THEN** its entry SHALL report `file_state` `downloaded`

#### Scenario: Some aired episodes missing
- **WHEN** a series has a file for some but not all of its aired episodes
- **THEN** its entry SHALL report `file_state` `partial` and expose the downloaded and aired episode counts (for example 18 and 28)

#### Scenario: No episode downloaded
- **WHEN** a series has aired episodes but none has a file
- **THEN** its entry SHALL report `file_state` `none`

#### Scenario: Series with no aired episodes
- **WHEN** a series has no aired episode yet
- **THEN** its entry SHALL report `file_state` `none` without error

### Requirement: Optional file filter for both listing endpoints
The Radarr movies and Sonarr series listing endpoints SHALL each accept an optional, repeatable `file` parameter whose values are `downloaded`, `partial`, and `none`, applied to the full catalog before pagination. An entry is included when its `file_state` equals any supplied value (logical OR). When the parameter is omitted, no file-state restriction SHALL apply.

#### Scenario: Single file value
- **WHEN** a listing request supplies `file=downloaded`
- **THEN** the response SHALL include only entries whose `file_state` is `downloaded`

#### Scenario: Multiple file values combine as OR
- **WHEN** a listing request supplies `file=none&file=partial`
- **THEN** the response SHALL include entries whose `file_state` is `none` or `partial`

#### Scenario: File filter omitted
- **WHEN** a listing request omits the `file` parameter
- **THEN** entries SHALL NOT be restricted by file state

#### Scenario: File filter combined with the other filters
- **WHEN** a listing request supplies `file` together with `status`, `search`, and/or a match-status filter
- **THEN** the endpoint SHALL return only entries satisfying every supplied filter, applied before pagination

#### Scenario: File filter requires no additional upstream calls
- **WHEN** a listing request supplies any `file` value
- **THEN** the endpoint SHALL determine each entry's file state from the same catalog fetch already used for the unfiltered listing, without per-item upstream requests

### Requirement: Optional monitored-status filter for both listing endpoints
The Radarr movies and Sonarr series listing endpoints SHALL each accept an optional, repeatable `status` parameter with values `monitored` and `unmonitored`, applied to the full catalog before pagination. Supplied values combine as logical OR. When omitted, the endpoint SHALL behave as if only `monitored` were supplied, preserving today's default. The former `missing` value is no longer recognized.

#### Scenario: Single value narrows to that status
- **WHEN** a listing request supplies `status=unmonitored`
- **THEN** the response SHALL include only unmonitored entries

#### Scenario: Both values return everything
- **WHEN** a listing request supplies `status=monitored&status=unmonitored`
- **THEN** the response SHALL include monitored and unmonitored entries alike

#### Scenario: No status filter supplied
- **WHEN** a listing request omits the status filter entirely
- **THEN** the endpoint SHALL return only monitored entries, exactly as it did before this filter existed

#### Scenario: Retired missing value is ignored
- **WHEN** a listing request supplies `status=missing`
- **THEN** the value SHALL be ignored like any other unrecognized value, and the endpoint SHALL behave as if the parameter had been omitted, returning HTTP 200

#### Scenario: Missing view is expressed through both axes
- **WHEN** a listing request supplies `status=monitored&file=none&file=partial`
- **THEN** the response SHALL include only monitored entries whose file state is `none` or `partial`

#### Scenario: Status filter combined with search and match-status filter
- **WHEN** a listing request supplies a status filter together with a `search` term and/or a match-status filter
- **THEN** the endpoint SHALL apply all supplied constraints together before pagination, returning only entries satisfying every one of them

#### Scenario: Status filter requires no additional upstream calls
- **WHEN** a listing request supplies any combination of status filter values
- **THEN** the endpoint SHALL determine each entry's monitored status entirely from the same Radarr/Sonarr catalog fetch already used to build the unfiltered listing, without issuing additional per-item upstream requests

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
