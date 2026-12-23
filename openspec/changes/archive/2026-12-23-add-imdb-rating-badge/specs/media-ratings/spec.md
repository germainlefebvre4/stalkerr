## ADDED Requirements

### Requirement: IMDb Score via MDBList
The system SHALL read the IMDb score from the `imdb` entry of the same MDBList answer as the Rotten Tomatoes scores, without any additional upstream request. The score SHALL be an integer percentage: MDBList's 0-100 score, or its value out of 10 multiplied by 10 when the score is absent.

#### Scenario: IMDb score present
- **WHEN** MDBList returns an `imdb` entry with a value of 6.5 out of 10
- **THEN** the response SHALL include an IMDb score of 65 with its vote count

#### Scenario: No IMDb data
- **WHEN** MDBList returns no `imdb` entry, or one with neither score nor value
- **THEN** the response SHALL omit the IMDb score and SHALL still include any other available score

### Requirement: TMDB and IMDb Badges
The ratings row of a title SHALL show the TMDB and IMDb badges, in that order, after the Rotten Tomatoes ones. Each SHALL link to the title's page on its site when that page is known, and SHALL be the panel's only link to it. A badge with a score SHALL show the logo and the percentage; without a score it SHALL stay as a logo link when the page is known, and SHALL be absent otherwise.

#### Scenario: Title with an IMDb score
- **WHEN** a panel shows a title whose IMDb score and IMDb id are known
- **THEN** the IMDb badge SHALL show the logo and the percentage and SHALL open the title's IMDb page in a new tab

#### Scenario: No score
- **WHEN** a panel shows a title whose IMDb id is known and whose IMDb score is not
- **THEN** the ratings row SHALL show a logo-only IMDb link

#### Scenario: Single link to IMDb
- **WHEN** a panel shows a title with a known IMDb id
- **THEN** the external links beside the ratings SHALL NOT hold a second IMDb link

## MODIFIED Requirements

### Requirement: Item Ratings Endpoint
The system SHALL expose `GET /api/v1/items/:id/ratings`, returning the TMDB user score, the IMDb score, the Rotten Tomatoes Tomatometer (critics) and the Rotten Tomatoes Popcornmeter (audience) of the movie or TV show the item is matched to. Each score is optional and SHALL be omitted when unknown. Scores are expressed as integer percentages (0-100) with an optional vote count.

#### Scenario: Ratings for a matched TV show
- **WHEN** a client requests the ratings of an item matched to a TV show for which TMDB and MDBList both provide data
- **THEN** the response SHALL contain the TMDB score, the IMDb score, the Tomatometer and the Popcornmeter, each with its percentage and vote count

#### Scenario: Ratings for a matched movie
- **WHEN** a client requests the ratings of an item matched to a movie
- **THEN** the lookup SHALL use the movie's TMDB id and the response SHALL have the same shape as for a TV show

#### Scenario: Unmatched item
- **WHEN** a client requests the ratings of an item with no associated movie or TV show
- **THEN** the system SHALL respond with a not-found error and SHALL NOT call any upstream service

#### Scenario: Unknown item
- **WHEN** a client requests the ratings of an item id that does not exist
- **THEN** the system SHALL respond with a not-found error

### Requirement: Optional MDBList Credential
The MDBList API key SHALL be optional. When no key is configured, the system SHALL NOT call MDBList and SHALL omit the IMDb score and report that Rotten Tomatoes data is not configured, without returning an error.

#### Scenario: No key configured
- **WHEN** ratings are requested and no MDBList API key resolves from any source
- **THEN** the system SHALL respond successfully with the available TMDB score only, and the response SHALL indicate that Rotten Tomatoes is not configured

#### Scenario: Key changed at runtime
- **WHEN** the MDBList API key is added or changed through the settings API
- **THEN** the next ratings lookup that needs MDBList SHALL use the new key without restarting the application

### Requirement: Ratings Cache Freshness
Cached ratings SHALL be considered fresh for 72 hours, after which the next request SHALL refresh them from upstream. A cached value obtained from MDBList (Rotten Tomatoes or IMDb) older than 7 days SHALL NOT be served under any circumstance. An entry cached from MDBList before the IMDb score was read SHALL be refreshed on the next request, whatever its age.

#### Scenario: Fresh cache hit
- **WHEN** ratings are requested for a title whose cache entry is younger than 72 hours
- **THEN** the system SHALL serve it without any upstream call

#### Scenario: Stale cache refreshed
- **WHEN** ratings are requested for a title whose cache entry is older than 72 hours and upstream responds successfully
- **THEN** the system SHALL replace the cached values with the new ones and serve them

#### Scenario: Cache never serves data older than seven days
- **WHEN** a Rotten Tomatoes cache entry is older than 7 days and the refresh fails
- **THEN** the response SHALL omit the Rotten Tomatoes scores

#### Scenario: Entry cached without the IMDb score
- **WHEN** ratings are requested for a title whose entry was cached from MDBList before the IMDb score was read, even less than 72 hours ago
- **THEN** the system SHALL query MDBList once and serve the following requests from the refreshed entry

### Requirement: Upstream Failure Resilience
When MDBList is unreachable, times out, rejects the key, or answers with a rate-limit or server error, the ratings request SHALL still succeed. The system SHALL serve any cached Rotten Tomatoes and IMDb value younger than 7 days, otherwise omit those scores. Transient failures SHALL NOT be cached as "no data", and a rate-limit answer SHALL be honored by not calling MDBList again until its `Retry-After` delay has elapsed.

#### Scenario: MDBList unavailable with a usable cache
- **WHEN** a refresh of a stale entry fails with a timeout and the entry is younger than 7 days
- **THEN** the system SHALL serve the cached Rotten Tomatoes scores

#### Scenario: MDBList unavailable without a cache
- **WHEN** MDBList fails for a title with no cache entry
- **THEN** the system SHALL respond successfully with the TMDB score only and SHALL NOT store an empty result

#### Scenario: Rate limited
- **WHEN** MDBList answers 429 with a `Retry-After` delay
- **THEN** the system SHALL NOT call MDBList again before that delay has elapsed, serving cache or omitting the scores in the meantime

#### Scenario: Invalid key
- **WHEN** MDBList rejects the configured key as unauthorized
- **THEN** the response SHALL omit the Rotten Tomatoes scores and the system SHALL log a warning that does not include the key
