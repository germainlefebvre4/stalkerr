# Spec Delta

## Purpose

Lets the single user permanently set aside suggested titles they are not interested in, review the titles they set aside and restore one, so the suggestions list renews as titles are consumed instead of showing the same titles on every visit.

## ADDED Requirements

### Requirement: Dismiss a Title
The system SHALL expose `POST /api/v1/suggestions/dismissals` taking a media type (`movie` or `tv`) and a TMDB id, and SHALL record that title as dismissed with the time of the dismissal. Dismissing a title that is already dismissed SHALL succeed without creating a second record and without changing the original time.

#### Scenario: Dismissing a movie
- **WHEN** a client sends `POST /api/v1/suggestions/dismissals` with media type `movie` and TMDB id 603
- **THEN** the response SHALL be `201`, and the movie SHALL be recorded as dismissed with the time of the dismissal

#### Scenario: Dismissing an already dismissed title
- **WHEN** a client dismisses a title that is already dismissed
- **THEN** the response SHALL be `200`, no second record SHALL exist and the original dismissal time SHALL be kept

#### Scenario: Invalid media type
- **WHEN** a client sends the media type `anime`
- **THEN** the system SHALL respond `400` with an error code and SHALL NOT record anything

#### Scenario: Invalid TMDB id
- **WHEN** a client sends a TMDB id that is missing, zero or negative
- **THEN** the system SHALL respond `400` with an error code and SHALL NOT record anything

### Requirement: Dismissal Scope and Permanence
A dismissal SHALL identify a title, not a playlist line: dismissing a TV show dismisses the whole series, and dismissing a movie dismisses it whatever its number of sources. A dismissal SHALL be global to the application, which has a single user, and SHALL carry no user identity. A dismissal SHALL be permanent: it has no expiry and only a restoration removes it.

#### Scenario: Dismissing a series
- **WHEN** a client dismisses a TV show that has 40 eligible episode lines
- **THEN** one dismissal SHALL be recorded and the whole series SHALL be dismissed

#### Scenario: Dismissal survives a restart
- **WHEN** a title was dismissed and the application restarts
- **THEN** the title SHALL still be dismissed

#### Scenario: No expiry
- **WHEN** a title was dismissed a year ago and was never restored
- **THEN** it SHALL still be dismissed

### Requirement: Dismissed Titles Never Suggested
A dismissed title SHALL NOT appear in any response of `GET /api/v1/suggestions`, whatever the media type filter, the recent filter, the ordering mode or the facets of the request. The exclusion SHALL hold even when the title is eligible, scored, and in the best-ranked titles.

#### Scenario: Best-ranked title dismissed
- **WHEN** the title ranked first is dismissed
- **THEN** it SHALL be absent from the full list, from the recent zone and from every ordering mode, and the title ranked second SHALL be the first of the list

#### Scenario: Dismissed title becomes recent
- **WHEN** a dismissed series receives a new `processed` episode line
- **THEN** it SHALL still NOT appear in the suggestions, including the `recent=true` response

### Requirement: Dismissals Free Their Place
A dismissed title SHALL be removed before the size cap of the ranked list is applied, so the titles ranked just beyond the cap move into the list and the list keeps its full size while enough eligible titles remain.

#### Scenario: Dismissal repopulates the list
- **WHEN** 16,000 titles are ranked, the maximum size is 100 and one of the 100 best is dismissed
- **THEN** the list SHALL still hold 100 titles and the title previously ranked 101st SHALL be listed

#### Scenario: Fewer titles than the maximum
- **WHEN** only 37 titles are ranked and one is dismissed
- **THEN** `total` SHALL be 36

### Requirement: Dismissals Do Not Alter Ratings or Coverage
Dismissals SHALL be applied after ranking, like the library exclusion. The weighted rating priors and the score coverage SHALL be computed over the eligible scored titles before any dismissal, so a title's weighted rating and the coverage figures do not change when another title is dismissed or restored.

#### Scenario: Weighted rating unchanged
- **WHEN** a title is dismissed
- **THEN** every other title SHALL carry the same weighted rating as before the dismissal

#### Scenario: Coverage unchanged
- **WHEN** a scored eligible title is dismissed
- **THEN** the reported number of eligible and scored titles SHALL be unchanged

### Requirement: List Dismissed Titles
The system SHALL expose `GET /api/v1/suggestions/dismissals`, returning the dismissed titles, most recently dismissed first, paginated with the `limit`/`offset` convention of the list endpoints. Each entry SHALL carry the media type, the TMDB id, the dismissal time and, when the title is still known to the application, its TMDB title, year and, when stored, `poster_path`. A dismissed title that is no longer known SHALL still be listed, without a title, so it can be restored.

#### Scenario: Listing
- **WHEN** three titles were dismissed on three different days
- **THEN** the response SHALL list the three, the latest dismissal first, with `total` equal to 3

#### Scenario: Title with details
- **WHEN** a dismissed movie is still stored in the application
- **THEN** its entry SHALL carry its TMDB title and year, and its `poster_path` when one is stored

#### Scenario: Title no longer stored
- **WHEN** a dismissed title has no stored movie or TV show anymore
- **THEN** its entry SHALL still be listed with its media type and TMDB id and no title

#### Scenario: Nothing dismissed
- **WHEN** no title is dismissed
- **THEN** the response SHALL be `200` with an empty list and `total` equal to 0

### Requirement: Restore a Dismissed Title
The system SHALL expose `DELETE /api/v1/suggestions/dismissals/{media_type}/{tmdb_id}`, removing the dismissal of that title. Restoring SHALL be idempotent. A restored title SHALL be treated like any other title: it is suggested again only if it is eligible, scored, not held by a library and within the ranked set.

#### Scenario: Restoring a title
- **WHEN** a client restores a dismissed title that is among the best-ranked titles
- **THEN** the response SHALL be `204`, the dismissal SHALL be removed and the title SHALL appear again at its rank

#### Scenario: Restoring a title that is not dismissed
- **WHEN** a client restores a title that has no dismissal
- **THEN** the response SHALL be `204` and nothing SHALL change

#### Scenario: Invalid media type
- **WHEN** a client restores with the media type `anime`
- **THEN** the system SHALL respond `400` with an error code

### Requirement: Dismissals Never Touch Other Systems
Dismissing or restoring a title SHALL only change the dismissal records of this application. It SHALL NOT modify any playlist item, movie or TV show record, SHALL NOT call TMDB, MDBList, Radarr or Sonarr, and SHALL NOT start a download or a scoring job.

#### Scenario: Dismissal leaves media untouched
- **WHEN** a title is dismissed
- **THEN** its playlist items SHALL keep their state and no request SHALL be sent to TMDB, MDBList, Radarr or Sonarr
