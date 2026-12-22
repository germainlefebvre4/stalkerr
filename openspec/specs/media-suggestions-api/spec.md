# media-suggestions-api Specification

## Purpose

Serves a ranked list of movies and TV shows worth downloading, drawn from processed playlist items that are not yet owned, ordered by a vote-weighted TMDB rating, with a highlight of recently processed titles. It reads stored data only so the page stays fast on catalogues of tens of thousands of lines.

## Requirements

### Requirement: Suggestions Endpoint
The system SHALL expose `GET /api/v1/suggestions`, returning a paginated list of suggested titles. Each entry SHALL carry one representative playlist item, in the same shape the items API returns (so a client can open the existing item details from it), together with the title's TMDB score (integer percentage), its vote count and the weighted rating used to rank it. The pagination envelope SHALL follow the existing `limit`/`offset` convention of the list endpoints.

#### Scenario: Default request
- **WHEN** a client requests `GET /api/v1/suggestions` with no parameters
- **THEN** the response SHALL be `200` with the first page of suggested movies and TV shows ranked best first, each entry holding a representative item, the TMDB score, the vote count and the weighted rating, plus `total`, `limit`, `offset` and `total_pages`

#### Scenario: Pagination
- **WHEN** a client requests `limit=20&offset=40`
- **THEN** the response SHALL contain at most 20 entries starting at the 41st ranked title, and `total` SHALL be the number of ranked titles matching the request, within the maximum size defined by the Bounded Ranking requirement

### Requirement: Suggestion Eligibility
A title SHALL be eligible only if it is matched to a TMDB movie or TV show, has at least one playlist item in the `processed` state, and has no playlist item in the `pending`, `downloading`, `organizing` or `downloaded` state. Items in the `failed` or `cancelled` state SHALL NOT make a title possessed.

#### Scenario: Title already downloaded under another line
- **WHEN** a movie has one `processed` line and another line in the `downloaded` state
- **THEN** the movie SHALL NOT appear in the suggestions

#### Scenario: Series with an episode in progress
- **WHEN** a TV show has `processed` episode lines and one episode in the `downloading` state
- **THEN** the TV show SHALL NOT appear in the suggestions

#### Scenario: Only failed or cancelled lines besides processed ones
- **WHEN** a title has `processed` lines and other lines in the `failed` or `cancelled` state, and none in a possessed state
- **THEN** the title SHALL remain eligible

#### Scenario: Unmatched items are never suggested
- **WHEN** a `processed` playlist item has no associated movie or TV show
- **THEN** it SHALL NOT contribute to any suggestion

### Requirement: One Entry per Title
The suggestions SHALL contain at most one entry per title, identified by media type and TMDB id, regardless of how many playlist items the title has (several lines for a movie, one per episode for a TV show). The representative item SHALL be the title's most recently created `processed` item.

#### Scenario: Series with many episodes
- **WHEN** a TV show has 40 eligible `processed` episode lines
- **THEN** the suggestions SHALL contain exactly one entry for it, whose item is its most recently created `processed` line

#### Scenario: Movie available from several sources
- **WHEN** a movie has `processed` lines from three playlist sources
- **THEN** the suggestions SHALL contain exactly one entry for it

### Requirement: Media Type Filter
The endpoint SHALL accept a `type` parameter with the values `movie`, `tv` and `all`, defaulting to `all`, restricting the list to that media type. An unrecognised value SHALL be rejected with a `400` error and SHALL NOT silently fall back to `all`.

#### Scenario: Movies only
- **WHEN** a client requests `type=movie`
- **THEN** every entry SHALL be a movie and `total` SHALL count only movies

#### Scenario: Invalid type
- **WHEN** a client requests `type=anime`
- **THEN** the system SHALL respond `400` with an error code and SHALL NOT return a list

### Requirement: Vote-Weighted Ranking
Suggestions SHALL be ordered by a weighted rating `WR = v/(v+m) × R + m/(v+m) × C`, best first, where `R` is the title's TMDB score on a 0-10 scale, `v` its vote count, `C` the mean `R` and `m` the median vote count of all eligible scored titles of the same media type. No minimum vote count SHALL exclude a title. Ties SHALL be broken by higher vote count, then by a stable title order.

#### Scenario: Few votes do not dominate
- **WHEN** one title scores 9.2 on 14 votes and another scores 8.4 on 600 votes, and `m` is around 300 and `C` around 6.5
- **THEN** the title with 600 votes SHALL be ranked before the title with 14 votes

#### Scenario: Prior computed per media type
- **WHEN** movies and TV shows have different median vote counts
- **THEN** each title SHALL be weighted with the mean and median of its own media type, whatever the `type` filter of the request

#### Scenario: Ranking is stable across pages
- **WHEN** a client requests consecutive pages of the same request without the underlying data changing
- **THEN** no title SHALL appear twice and none SHALL be skipped

### Requirement: Unscored Titles Are Not Ranked
A title with no stored TMDB score (not scored yet, TMDB had no data, or zero votes) SHALL NOT appear in the suggestions and SHALL NOT be ranked as an average title. It SHALL still count in the score coverage.

#### Scenario: Title not scored yet
- **WHEN** an eligible title has no stored TMDB score
- **THEN** it SHALL be absent from the ranked list and counted as not scored in the coverage

#### Scenario: Title with zero votes
- **WHEN** TMDB reported zero votes for an eligible title
- **THEN** it SHALL be absent from the ranked list

### Requirement: Recently Processed Highlight
The endpoint SHALL accept `recent=true`, restricting the list to eligible titles that have at least one `processed` item created within the last 7 days, ranked with the same weighted rating and the same media type priors as the full list. The window SHALL be measured on the item's creation time, not on its last processing time.

#### Scenario: Title with a new episode
- **WHEN** a TV show first seen months ago received a new `processed` episode line 2 days ago
- **THEN** it SHALL be included by `recent=true`

#### Scenario: Re-processed old item
- **WHEN** an item created 3 months ago is processed again today
- **THEN** it SHALL NOT make its title recent

#### Scenario: Recent rank matches full rank
- **WHEN** the same title appears with `recent=true` and without
- **THEN** it SHALL carry the same weighted rating in both responses

### Requirement: Library Exclusion
A title already present in the Radarr or Sonarr library SHALL NOT be suggested, whether or not it is monitored and whether or not any file has been downloaded. A movie SHALL be matched by its TMDB id against the Radarr library. A TV show SHALL be matched against the Sonarr library by its TVDB id, or by its TMDB id when Sonarr provides one; titles and years SHALL NOT be compared. The exclusion SHALL apply identically to the highlight request (`recent=true`) and to the full list.

#### Scenario: Movie known to Radarr but not downloaded
- **WHEN** an eligible movie is in the Radarr library as monitored with no file
- **THEN** it SHALL NOT appear in the suggestions

#### Scenario: Movie downloaded by Radarr
- **WHEN** an eligible movie is in the Radarr library with a file
- **THEN** it SHALL NOT appear in the suggestions

#### Scenario: Series known to Sonarr by TVDB id
- **WHEN** an eligible TV show has a TVDB id that is in the Sonarr library
- **THEN** it SHALL NOT appear in the suggestions

#### Scenario: Series known to Sonarr by TMDB id only
- **WHEN** an eligible TV show has no TVDB id and its TMDB id is reported by a Sonarr series
- **THEN** it SHALL NOT appear in the suggestions

#### Scenario: Series that cannot be matched
- **WHEN** an eligible TV show has no TVDB id and no Sonarr series carries its TMDB id, even if a Sonarr series has the same title and year
- **THEN** it SHALL remain in the suggestions

#### Scenario: Same exclusion in the zone and in the list
- **WHEN** a title is in a library and is also recent
- **THEN** it SHALL be absent from the `recent=true` response and from the full list

### Requirement: Ranking Independent of the Libraries
The library exclusion SHALL be applied after ranking: the weighted rating priors and the score coverage SHALL be computed over the eligible scored titles before the exclusion, so that a title's weighted rating does not depend on whether a library could be read.

#### Scenario: Ranks do not depend on the libraries
- **WHEN** the same request is made once with the libraries read and once with a library unavailable
- **THEN** every title present in both responses SHALL carry the same weighted rating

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

### Requirement: Degraded Service When a Library Is Unavailable
When a service is `unavailable` the endpoint SHALL still answer `200`, serve the list without that service's exclusion, and SHALL NOT reuse an expired snapshot of it.

#### Scenario: Radarr unreachable
- **WHEN** Radarr is configured but does not answer
- **THEN** the response SHALL be `200`, `library.radarr` SHALL be `unavailable`, and movies SHALL be listed without the Radarr exclusion while series are still filtered by Sonarr

### Requirement: Bounded Ranking
The ranked suggestions SHALL be limited to the best N titles, taken after ranking, the `type` and `recent` filters and the library exclusion, where N is the configured maximum (`suggestions.max_results`, default 100). `total` and `total_pages` SHALL describe the bounded set, pagination SHALL operate inside it, and an `offset` at or beyond N SHALL return an empty page. The cap SHALL NOT change the score coverage.

#### Scenario: Large catalogue
- **WHEN** 16,000 titles are ranked and the maximum is 100
- **THEN** `total` SHALL be 100, the 5th page of 20 SHALL hold ranks 81 to 100, and a request with `offset=100` SHALL return no entry

#### Scenario: Excluded titles do not shrink the list
- **WHEN** 10 of the 100 best-ranked titles are in a library
- **THEN** they SHALL be removed and the next ranked titles SHALL take their place so that the list still holds 100 titles

#### Scenario: Fewer titles than the maximum
- **WHEN** only 37 titles are ranked
- **THEN** `total` SHALL be 37

### Requirement: Score Coverage
Every response SHALL report the score coverage of the requested media type: how many eligible titles have a stored TMDB score and how many are eligible in total, independently of pagination, of `recent`, of the maximum size and of the library exclusion.

#### Scenario: Backfill in progress
- **WHEN** 12,000 of 16,000 eligible titles have been scored
- **THEN** the response SHALL report 12,000 scored out of 16,000 eligible

#### Scenario: No score available at all
- **WHEN** no eligible title has a stored score (for example TMDB is not configured)
- **THEN** the response SHALL be `200` with an empty list and a scored count of 0, not an error

### Requirement: Read-Only Access
The endpoint SHALL only read stored data and, through the library snapshot, the Radarr and Sonarr libraries. It SHALL NOT call TMDB or MDBList, SHALL NOT modify any record in this application, in Radarr or in Sonarr, and SHALL NOT trigger a scoring job.

#### Scenario: Unscored titles do not trigger lookups
- **WHEN** a client requests suggestions while many eligible titles are unscored
- **THEN** no request SHALL be sent to TMDB or MDBList

#### Scenario: Radarr and Sonarr are only read
- **WHEN** the library snapshot is refreshed
- **THEN** only `GET` requests SHALL be sent to Radarr and Sonarr
