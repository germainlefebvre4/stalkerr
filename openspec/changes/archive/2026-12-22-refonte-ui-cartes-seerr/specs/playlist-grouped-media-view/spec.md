# Spec Delta

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Grouped Media Sub-Tab
**Reason**: The icon-only switch between the Items and "Films & Séries" views is replaced by the labelled "Titres" control (En vrac / Par série), which applies to both the Liste and Album presentations.
**Migration**: See capability `playlist-display-modes`, requirements "Titres Control" and "Affichage Control". The grouped listing endpoint and its filters are unchanged.
