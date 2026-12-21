# playlist-grouped-media-view Specification

## Purpose

Defines the grouped, movie/TV-show-level data behind the Playlist's "Par série" (Titres) mode: a listing endpoint that collapses episode-level items into one entry per movie or per show, with season range, item and state counts and latest run, so users can see what was fetched recently without paging through every episode.

## Requirements

### Requirement: Server-Side Grouped Listing Endpoint
The system SHALL expose `GET /api/v1/items/grouped`, which returns one entry per distinct movie (grouped by TMDB movie identity) and one entry per distinct TV show (grouped by TMDB show identity, independent of season/episode), paginated via `limit`/`offset` query parameters with the same semantics as `GET /api/v1/items`. The reported pagination total SHALL count distinct groups, not underlying items.

#### Scenario: A show with many episodes collapses into one group
- **WHEN** a TV show has 100 processed episodes across 5 seasons ingested overnight
- **THEN** `GET /api/v1/items/grouped` SHALL return exactly one entry for that show, and that entry SHALL count as one unit toward `limit`/`offset` pagination, not 100.

#### Scenario: Pagination reflects distinct groups
- **WHEN** the result set contains 3 distinct movies and 2 distinct TV shows matching the current filters
- **THEN** the endpoint's reported total SHALL be 5, regardless of how many underlying `processed_lines` rows belong to those movies/shows.

### Requirement: Grouped Row Content
Each movie or TV-show group entry SHALL include the title and year. Each TV-show group entry SHALL additionally include the range of seasons covered by the episodes contributing to that group (e.g. `S01`-`S05`), computed from the minimum and maximum non-null season values among the episodes belonging to the group's most-recent-processing-run (the run reported by its run-attribution field, capability `processing-run-items`); when the group has no run-attribution value, the range SHALL instead be computed from all of the group's underlying items. Movie group entries SHALL NOT include a season range.

#### Scenario: Movie group has no season range
- **WHEN** a movie group entry is returned
- **THEN** it SHALL include its title and year and SHALL NOT include season range information.

#### Scenario: TV show group spans multiple seasons
- **WHEN** a TV show's episodes from its most recent processing run span seasons 1 through 5
- **THEN** the group entry's season range SHALL be reported as spanning `S01` to `S05`.

#### Scenario: TV show group is a single season
- **WHEN** all of a TV show's episodes from its most recent processing run belong to season 2
- **THEN** the group entry's season range SHALL be reported as a single season, `S02`, rather than a range.

#### Scenario: Season range narrows to the latest run, not the show's full history
- **WHEN** a TV show has episodes from seasons 1 through 12 ingested by earlier processing runs, and its most recent processing run only added episodes for seasons 13 and 14
- **THEN** the group entry's season range SHALL be reported as `S13`-`S14`, not `S01`-`S14`.

#### Scenario: Season range falls back to full history when no run is attributed
- **WHEN** a TV show group's most recent contributing item predates run attribution being recorded, so the group has no run-attribution value
- **THEN** the group entry's season range SHALL be computed from all of that show's underlying items, matching the behavior before run-scoping was introduced.

### Requirement: Grouped Row Reports Its Most Recent Processing Run
Each movie, TV-show, or unmatched pseudo-group entry returned by `GET /api/v1/items/grouped` SHALL include the `processing_logs` id attributed to the same contributing item whose timestamp is reported as the group's `latest_activity`, or no value when that item predates run attribution being recorded.

#### Scenario: A group's reported run matches its most recent item's run
- **WHEN** a movie group's most recent contributing item was created by processing run `42`
- **THEN** the group entry SHALL report `42` as its run-attribution value.

#### Scenario: A group predating run attribution reports no run
- **WHEN** a group's most recent contributing item predates run attribution being recorded
- **THEN** the group entry SHALL report no run-attribution value, rather than a fabricated one.

### Requirement: Grouped Row Reports Item Count And State Counts
Each group entry returned by `GET /api/v1/items/grouped` SHALL include `item_count` and `state_counts` (items per pipeline state), computed from the same items as its season range, after the active filters. Existing fields, ordering and pagination SHALL NOT change.

#### Scenario: Counts cover the latest run
- **WHEN** a TV show's most recent processing run added nine episodes, of which eight are `downloaded` and one is `failed`, and earlier runs added forty more
- **THEN** its entry SHALL report `item_count` 9 and `state_counts` with 8 `downloaded` and 1 `failed`

#### Scenario: Counts respect the active filters
- **WHEN** the `state=downloaded` filter is applied and a show's latest run has eight downloaded and one failed episode
- **THEN** its entry SHALL report `item_count` 8 and 8 `downloaded`, and no `failed`

#### Scenario: Group without run attribution falls back to its whole history
- **WHEN** a group's most recent contributing item predates run attribution being recorded
- **THEN** its counts SHALL be computed from all of the group's matching items

#### Scenario: A movie reports a count of one
- **WHEN** a movie group with one item in the `downloaded` state is returned
- **THEN** its entry SHALL report `item_count` 1 and 1 `downloaded`

#### Scenario: Backward compatible
- **WHEN** a client that ignores the new fields requests the endpoint
- **THEN** every previously documented field, the ordering and the pagination total SHALL be unchanged

### Requirement: Default Ordering by Most Recent Activity
`GET /api/v1/items/grouped` SHALL order results by the most recent `created_at` among each group's contributing items, descending, and SHALL NOT accept a `sort` parameter to change this ordering.

#### Scenario: A show with a new episode outranks an older, larger show
- **WHEN** Show A last received a new episode yesterday and Show B (with more total episodes) received a new episode last night
- **THEN** Show B SHALL be ordered before Show A in the grouped listing.

### Requirement: Existing Item Filters Apply Before Grouping
`GET /api/v1/items/grouped` SHALL accept the same `content_type`, `state`, `group_title`, `tvg_name`, and `tmdb_enriched` query parameters as `GET /api/v1/items`, with identical matching semantics, applied to the underlying items before they are grouped. A group SHALL be included in the response if and only if at least one of its underlying items matches the active filters, and any aggregated field (season range, most-recent-activity ordering) SHALL be computed only from the matching items.

#### Scenario: A group is hidden when no underlying item matches
- **WHEN** the `state=downloaded` filter is applied and a TV show has zero episodes in the `downloaded` state
- **THEN** that show SHALL NOT appear in the grouped listing.

#### Scenario: A group's season range reflects only the matching items
- **WHEN** the `state=downloaded` filter is applied and a TV show has episodes in seasons 1 through 5 but only its season-2 episodes are `downloaded`
- **THEN** that show's group entry SHALL appear with a season range of `S02`, not `S01`-`S05`.

### Requirement: Unmatched Items Grouped Into Fixed Pseudo-Groups
Items with no TMDB association (`content_type=movies` with no linked movie, or `content_type=tvshows` with no linked TV show) SHALL NOT be distributed into per-title groups. Instead, `GET /api/v1/items/grouped` SHALL report at most two fixed pseudo-group entries — one for unmatched movies and one for unmatched TV shows — each present only when at least one matching unmatched item exists.

#### Scenario: Unmatched movies produce a single pseudo-group
- **WHEN** 6 movie items have no linked movie record and match the active filters
- **THEN** the response SHALL include exactly one "unmatched movies" pseudo-group entry, not 6 separate entries.

#### Scenario: Pseudo-group absent when there is nothing unmatched
- **WHEN** every TV-show item matching the active filters has a linked TV show record
- **THEN** the response SHALL NOT include an "unmatched TV shows" pseudo-group entry.

### Requirement: Grouping Scope Limited to Movies and TV Shows
`GET /api/v1/items/grouped` SHALL only ever produce entries for `content_type` values `movies` and `tvshows`. Items with `content_type` of `channels` or `uncategorized` SHALL be excluded from the grouped listing regardless of the `content_type` filter value.

#### Scenario: Channels are never grouped
- **WHEN** the grouped endpoint is queried with no `content_type` filter
- **THEN** the response SHALL contain no entries derived from `channels` or `uncategorized` items.

### Requirement: Expanding a Group Lists Its Underlying Items
Clicking a group row (movie, TV show, or unmatched pseudo-group) in the "Films & Séries" view SHALL expand an inline section listing only the underlying items attributed to that group's most recent processing run (the run reported by the group's run-attribution field, capability `processing-run-items`), rendered with the same columns, state badges, and per-item actions (association/correction, pipeline reset) as the "Items" view's table, independently paginated from the group's own pagination. When the group's run-attribution field has no value (its most recent contributing item predates run attribution being recorded), the expanded section SHALL instead list all of that group's underlying items, unscoped by run. Clicking one of those underlying item rows (anywhere other than its action buttons) SHALL open the same details sidepanel used by the "Items" view for that item, without collapsing the expanded group.

#### Scenario: Expanding a TV show with many episodes
- **WHEN** the user clicks a TV-show group row whose 100 episodes span 5 seasons
- **THEN** the system SHALL expand an inline item list scoped to that show's episodes from its most recent processing run, showing a first page of items with its own pagination controls rather than all 100 at once.

#### Scenario: Expanding a movie group
- **WHEN** the user clicks a movie group row
- **THEN** the system SHALL expand an inline item list scoped to items linked to that movie and attributed to the group's most recent processing run, with the same columns and actions as the Items view.

#### Scenario: Expanding an unmatched pseudo-group
- **WHEN** the user clicks the "unmatched TV shows" pseudo-group row
- **THEN** the system SHALL expand an inline item list scoped to TV-show items with no linked TV show record, attributed to the pseudo-group's most recent processing run.

#### Scenario: Older items from earlier runs are hidden
- **WHEN** a movie group's most recent processing run added one new item last night, and that movie also has items linked from processing runs on previous nights
- **THEN** the expanded item list SHALL show only last night's item, not the items from previous runs.

#### Scenario: A group predating run attribution lists all its items
- **WHEN** a group's most recent contributing item predates run attribution being recorded, so the group has no run-attribution value
- **THEN** the expanded item list SHALL show all of that group's underlying items, matching the behavior before run-scoping was introduced, rather than an empty list.

#### Scenario: Clicking an underlying item opens its details sidepanel
- **WHEN** the user clicks an item row inside an expanded group's item list
- **THEN** the system SHALL open the details sidepanel for that item, showing the same TMDB metadata, pipeline state badges, and ingestion provenance as when opened from the "Items" view, and the expanded group SHALL remain expanded.

#### Scenario: Row-level action buttons do not open the sidepanel
- **WHEN** the user clicks the "Associate"/"Correct" or "Reset" action button on an item row inside an expanded group's item list
- **THEN** the system SHALL perform that action without opening the details sidepanel.

### Requirement: Item Listing Supports Filtering by Movie or Show Identity
`GET /api/v1/items` SHALL accept two additional optional query parameters: `movie_id` (integer), restricting results to items linked to that movie, and `tmdb_id` (integer), restricting results to `tvshows`-content-type items whose linked TV show's TMDB id matches the given value regardless of season or episode.

#### Scenario: Filtering items by movie_id
- **WHEN** a client requests `GET /api/v1/items?movie_id=123`
- **THEN** the system SHALL return only items whose linked movie has id `123`.

#### Scenario: Filtering items by tmdb_id returns all of a show's episodes
- **WHEN** a client requests `GET /api/v1/items?content_type=tvshows&tmdb_id=456`
- **THEN** the system SHALL return every item linked to a TV show record whose TMDB id is `456`, across all of that show's seasons and episodes.

### Requirement: Date-Group Headers Reused for Grouped View
When the "Films & Séries" view is displayed, the system SHALL render the same day-based group headers ("Aujourd'hui"/"Hier"/full date, localized) used by the Items view, positioned above the first group entry of each distinct calendar day, using each group entry's most-recent-activity timestamp as its date.

#### Scenario: Groups from the same day share one header
- **WHEN** three group entries all have their most-recent activity on the same calendar day
- **THEN** the system SHALL render one date-group header above the first of the three, with no separator between the other two.
