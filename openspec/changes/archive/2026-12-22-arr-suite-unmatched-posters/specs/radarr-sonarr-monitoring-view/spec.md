# Spec Delta

## MODIFIED Requirements

### Requirement: Rows show the title's poster
Each Films and Séries row SHALL show the entry's TMDB poster when it has one. A Séries entry without `poster_path` but with `tvdb_id` SHALL ask the series poster lookup for it, without delaying the list. Otherwise, or if the image fails to load, the row SHALL show a slab in the title's ink.

#### Scenario: Row with a poster
- **WHEN** a listed entry has a `poster_path`
- **THEN** its row SHALL show that poster

#### Scenario: Row without a poster
- **WHEN** a listed movie has no `poster_path`, or a listed series has neither `poster_path` nor `tvdb_id`
- **THEN** its row SHALL show the slab in the title's ink

#### Scenario: Series poster arrives after the list
- **WHEN** a listed series has no `poster_path` and has a `tvdb_id`
- **THEN** the list SHALL be shown at once, and the row SHALL show the ink slab until its poster has loaded

#### Scenario: Series with no poster anywhere
- **WHEN** the series poster lookup answers with an error
- **THEN** the row SHALL keep the ink slab, with no broken image and no error message

#### Scenario: Poster asked again after a reload
- **WHEN** a row's poster failed to load and the list is loaded again
- **THEN** the row SHALL ask for its poster again

#### Scenario: Rows outside the viewport
- **WHEN** a row is far from the visible part of the list
- **THEN** its poster SHALL NOT be requested until it approaches the viewport

## ADDED Requirements

### Requirement: Detail panels show the title's poster
The Arr-Suite movie and series detail panels SHALL show the same title artwork as the row they were opened from, including for a title with no playlist match, and an ink block when there is none.

#### Scenario: Unmatched movie with a poster
- **WHEN** the user opens an unmatched movie whose row shows a poster
- **THEN** the panel SHALL show that poster

#### Scenario: Unmatched series with a poster
- **WHEN** the user opens a series with no matched episode whose row shows a poster
- **THEN** the panel SHALL show that poster

#### Scenario: Title without a poster
- **WHEN** no poster can be obtained for the opened title
- **THEN** the panel SHALL show the ink block
