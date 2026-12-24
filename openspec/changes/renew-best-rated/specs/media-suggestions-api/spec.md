# Spec Delta

## ADDED Requirements

### Requirement: Ordering Mode
The endpoint SHALL accept a `mode` parameter with the values `best` and `discoveries`, defaulting to `best`. The `best` mode SHALL behave exactly as the endpoint did before the `mode` parameter existed. An unrecognised value SHALL be rejected with a `400` error and SHALL NOT silently fall back to `best`. The `mode` parameter SHALL combine freely with `type`, `recent` and the facets.

#### Scenario: No mode given
- **WHEN** a client requests `GET /api/v1/suggestions` without `mode`
- **THEN** the response SHALL be the same list, in the same order, as with `mode=best`

#### Scenario: Invalid mode
- **WHEN** a client requests `mode=random`
- **THEN** the system SHALL respond `400` with an error code and SHALL NOT return a list

#### Scenario: Discoveries restricted to a type
- **WHEN** a client requests `mode=discoveries&type=movie`
- **THEN** every entry SHALL be a movie and the selection SHALL be made among movies only

### Requirement: Discoveries Selection
In the `discoveries` mode the endpoint SHALL take the best K titles in `best` order, after the media type, recent and facet filters, the library exclusion and the dismissal exclusion, then SHALL order that window by the weekly rotation and keep the first N titles, where N is the configured maximum of the Bounded Ranking requirement. Each entry SHALL still carry the true score, vote count and weighted rating of its title, never a rotation value.

#### Scenario: Selection inside the window
- **WHEN** 16,000 titles are ranked, the window is 300 and the maximum is 100
- **THEN** the list SHALL hold 100 titles, every one ranked within the best 300 of the `best` order, and `total` SHALL be 100

#### Scenario: Window larger than the ranked set
- **WHEN** only 60 titles are ranked in `discoveries` mode
- **THEN** all 60 SHALL be listed, in rotation order, and `total` SHALL be 60

#### Scenario: Ratings are unchanged
- **WHEN** a title appears in both `best` and `discoveries` responses
- **THEN** it SHALL carry the same score, vote count and weighted rating in both

#### Scenario: Excluded titles do not enter the window
- **WHEN** a title of the best 300 is held by a library or dismissed
- **THEN** it SHALL be removed before the window is formed and the title ranked just beyond SHALL take its place in the window

### Requirement: Discovery Window Size
The discovery window K SHALL be the configured value `suggestions.discovery_window`, defaulting to 300 when it is unset or invalid. A window smaller than the maximum size N SHALL be raised to N.

#### Scenario: Default window
- **WHEN** `suggestions.discovery_window` is not configured
- **THEN** the window SHALL be 300

#### Scenario: Window smaller than the maximum
- **WHEN** the configured window is 50 and the maximum is 100
- **THEN** the window SHALL be treated as 100

#### Scenario: Invalid window
- **WHEN** the configured window is zero or negative
- **THEN** the window SHALL be 300

### Requirement: Weekly Stable Rotation
The `discoveries` order SHALL depend only on the calendar week (ISO 8601 week, UTC), the media type and the TMDB id of each title: titles SHALL be ordered by a deterministic function of these three values, ties falling back to the `best` order. It SHALL NOT depend on the time of the request, on a random draw per request, or on any stored state. Within one week the same request SHALL return the same list in the same order, so consecutive pages never repeat or skip a title.

#### Scenario: Same week, same list
- **WHEN** a client requests `mode=discoveries` twice on the same day with the same parameters and unchanged data
- **THEN** both responses SHALL hold the same titles in the same order

#### Scenario: Pages are consistent
- **WHEN** a client requests consecutive pages of `mode=discoveries` within one week
- **THEN** no title SHALL appear twice and none SHALL be skipped

#### Scenario: New week, new order
- **WHEN** the same request is made in two different calendar weeks
- **THEN** the order of the window SHALL be derived from each week, so the two lists SHALL NOT be constrained to be identical

#### Scenario: Dismissal does not reshuffle
- **WHEN** a title of the current list is dismissed in the middle of the week
- **THEN** the other titles already in the list SHALL keep their relative order and only the title entering the window SHALL be new

#### Scenario: Rotation with the recent filter
- **WHEN** a client requests `mode=discoveries&recent=true`
- **THEN** only titles processed in the last 7 days SHALL be eligible for the window, ordered by the same weekly rotation

### Requirement: Genre Facet
The endpoint SHALL accept a `genre` parameter restricting the list to titles that have that genre. The comparison SHALL be on the whole genre name, case-insensitive, never on a part of a name. A genre TMDB keeps for series SHALL also match the movie genres it covers, as defined by the Series Genres requirement. A title SHALL be matched on the genres of its representative item, as shown on its entry. A title with no known genre SHALL NOT match a genre. An empty `genre` SHALL be the same as no `genre`. A genre that no title has SHALL return an empty list, not an error.

#### Scenario: Restricting to a genre
- **WHEN** a client requests `genre=Thriller`
- **THEN** every entry SHALL have the genre Thriller among its genres, and `total` SHALL count only those titles

#### Scenario: Whole name only
- **WHEN** a client requests `genre=Fiction` and a title has the genre `Science Fiction` only
- **THEN** that title SHALL NOT be listed

#### Scenario: Case-insensitive
- **WHEN** a client requests `genre=thriller` and a title has the genre `Thriller`
- **THEN** the title SHALL be listed

#### Scenario: Title without genres
- **WHEN** a title has no stored genre
- **THEN** it SHALL NOT appear in any response that carries a `genre`

#### Scenario: Unknown genre
- **WHEN** a client requests a genre that no title has
- **THEN** the response SHALL be `200` with an empty list

### Requirement: Series Genres
When the TMDB language is English or French, a series genre covering movie genres SHALL count as each of them, both to match a `genre` parameter and in the facet values, where its own name SHALL NOT be listed: "Action & Adventure" as Action and Adventure, "Sci-Fi & Fantasy" as Science Fiction and Fantasy, "War & Politics" as War, under the names of the configured language. The stored name SHALL still match a `genre` parameter.

#### Scenario: One value for both media types
- **WHEN** a client requests `type=all&genre=Action`
- **THEN** series whose genre is "Action & Adventure" SHALL be listed along with Action movies

#### Scenario: Other metadata language
- **WHEN** the TMDB language is neither English nor French
- **THEN** series genres SHALL be listed and matched as stored

### Requirement: Decade Facet
The endpoint SHALL accept a `decade` parameter, a year that is a multiple of 10 (for example `1980`), restricting the list to titles whose year is within that decade (1980 to 1989 inclusive). A title SHALL be matched on the year of its representative item, as shown on its entry. A title with no known year SHALL NOT match a decade. A value that is not a multiple of 10 SHALL be rejected with a `400` error.

#### Scenario: Restricting to a decade
- **WHEN** a client requests `decade=1990`
- **THEN** every entry SHALL have a year between 1990 and 1999 inclusive

#### Scenario: Invalid decade
- **WHEN** a client requests `decade=1993` or `decade=eighties`
- **THEN** the system SHALL respond `400` with an error code and SHALL NOT return a list

#### Scenario: Genre and decade together
- **WHEN** a client requests `genre=Drama&decade=1970`
- **THEN** every entry SHALL match both facets

### Requirement: Facets Apply Before the Cap
The genre and decade facets SHALL be applied after ranking and before the size cap, with the other filters, so that `total`, `total_pages` and the maximum size describe the best N titles of the facet, not the facet's share of the global best N. The weighted rating priors and the score coverage SHALL NOT depend on the facets.

#### Scenario: Facet opens other titles
- **WHEN** only 4 of the global best 100 titles are Westerns and 250 Westerns are ranked in total
- **THEN** `genre=Western` SHALL list the best 100 Westerns, among them titles ranked beyond the global best 100

#### Scenario: Ratings do not depend on the facet
- **WHEN** a title appears with a facet and without
- **THEN** it SHALL carry the same weighted rating in both responses

### Requirement: Facet Values
Every response SHALL carry the facet values available for the requested media type: the genres, each with the number of titles that have it, and the decades, each with the number of titles in it, as defined by the Facet Values Scope requirement. The values SHALL come from the stored data, never from a fixed list.

#### Scenario: Genres of the requested type
- **WHEN** a client requests `type=tv`
- **THEN** the genre values SHALL be those of ranked TV shows only, each with its number of titles

#### Scenario: No ranked title
- **WHEN** no title is ranked for the requested type
- **THEN** the genre and decade values SHALL be empty lists

### Requirement: Facet Values Scope
The facet values SHALL be those of the ranked titles of the requested type that remain after the library exclusion and the dismissal exclusion, before the size cap, and SHALL NOT depend on the `genre`, `decade`, `recent` or `mode` parameters. The count of a genre SHALL follow the `decade` parameter and the count of a decade the `genre` parameter, so it MAY be 0; neither SHALL depend on `recent` or `mode`.

#### Scenario: Selecting a facet does not hide the others
- **WHEN** a client requests `genre=Thriller`
- **THEN** the genre values SHALL still list every genre, not only those that co-occur with Thriller

#### Scenario: Counts follow the other facet
- **WHEN** a client requests `decade=1980` and every Western dates from the 1990s
- **THEN** `Western` SHALL be in the genre values with a count of 0

#### Scenario: Excluded titles are not counted
- **WHEN** the only title of the genre `Western` is dismissed
- **THEN** `Western` SHALL no longer be in the genre values

## MODIFIED Requirements

### Requirement: Vote-Weighted Ranking
In the `best` mode, suggestions SHALL be ordered by a weighted rating `WR = v/(v+m) × R + m/(v+m) × C`, best first, where `R` is the title's TMDB score on a 0-10 scale, `v` its vote count, `C` the mean `R` and `m` the median vote count of all eligible scored titles of the same media type. No minimum vote count SHALL exclude a title. Ties SHALL be broken by higher vote count, then by a stable title order. The weighted rating of a title SHALL be computed identically in every mode.

#### Scenario: Few votes do not dominate
- **WHEN** one title scores 9.2 on 14 votes and another scores 8.4 on 600 votes, and `m` is around 300 and `C` around 6.5
- **THEN** the title with 600 votes SHALL be ranked before the title with 14 votes

#### Scenario: Prior computed per media type
- **WHEN** movies and TV shows have different median vote counts
- **THEN** each title SHALL be weighted with the mean and median of its own media type, whatever the `type` filter of the request

#### Scenario: Ranking is stable across pages
- **WHEN** a client requests consecutive pages of the same request without the underlying data changing
- **THEN** no title SHALL appear twice and none SHALL be skipped

### Requirement: Bounded Ranking
The ranked suggestions SHALL be limited to N titles, the configured maximum (`suggestions.max_results`, default 100): the best N in `best` mode, the N of the Discoveries Selection in `discoveries` mode, both taken after ranking, the filters and the library and dismissal exclusions. `total` and `total_pages` SHALL describe the bounded set, an `offset` at or beyond N SHALL return an empty page, and the cap SHALL NOT change the score coverage.

#### Scenario: Large catalogue
- **WHEN** 16,000 titles are ranked and the maximum is 100
- **THEN** `total` SHALL be 100, the 5th page of 20 SHALL hold ranks 81 to 100, and a request with `offset=100` SHALL return no entry

#### Scenario: Excluded titles do not shrink the list
- **WHEN** 10 of the 100 best-ranked titles are in a library or dismissed
- **THEN** they SHALL be removed and the next ranked titles SHALL take their place so that the list still holds 100 titles

#### Scenario: Fewer titles than the maximum
- **WHEN** only 37 titles are ranked
- **THEN** `total` SHALL be 37

### Requirement: Score Coverage
Every response SHALL report the score coverage of the requested media type: how many eligible titles have a stored TMDB score and how many are eligible in total, independently of pagination, of `recent`, of the ordering mode, of the genre and decade facets, of the maximum size, of the library exclusion and of the dismissal exclusion.

#### Scenario: Backfill in progress
- **WHEN** 12,000 of 16,000 eligible titles have been scored
- **THEN** the response SHALL report 12,000 scored out of 16,000 eligible

#### Scenario: No score available at all
- **WHEN** no eligible title has a stored score (for example TMDB is not configured)
- **THEN** the response SHALL be `200` with an empty list and a scored count of 0, not an error

#### Scenario: Facets and dismissals do not change the coverage
- **WHEN** a client adds a genre facet or dismisses a scored title
- **THEN** the reported number of scored and eligible titles SHALL be unchanged

### Requirement: Read-Only Access
The `GET /api/v1/suggestions` endpoint SHALL only read stored data, including the dismissals, and, through the library snapshot, the Radarr and Sonarr libraries. It SHALL NOT call TMDB or MDBList, SHALL NOT modify any record in this application, in Radarr or in Sonarr, and SHALL NOT trigger a scoring job, whatever its mode and facets. Dismissals SHALL be written only through the dismissal endpoints.

#### Scenario: Unscored titles do not trigger lookups
- **WHEN** a client requests suggestions while many eligible titles are unscored
- **THEN** no request SHALL be sent to TMDB or MDBList

#### Scenario: Radarr and Sonarr are only read
- **WHEN** the library snapshot is refreshed
- **THEN** only `GET` requests SHALL be sent to Radarr and Sonarr

#### Scenario: Requests write nothing
- **WHEN** a client requests suggestions in any mode and with any facet
- **THEN** no record SHALL be created, changed or deleted, dismissals included
