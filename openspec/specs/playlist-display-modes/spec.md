# playlist-display-modes Specification

## Purpose

Defines how the Playlist page presents processed titles: two independent controls (Affichage: Liste or Album; Titres: En vrac or Par série), the day-based organisation shared by every combination, the series card and title panel, and the persistence of the choices.

## Requirements

### Requirement: Affichage Control
The Playlist page SHALL offer an "Affichage" segmented control with two options, "Liste" and "Album", that changes only how the same titles are presented. "Liste" SHALL render dense rows (a table on desktop, stacked cards on mobile); "Album" SHALL render a grid of title cards. Filters, search, sort and pagination SHALL be unaffected by this control.

#### Scenario: Switching to Album keeps the filters
- **WHEN** the type filter is "Séries", the state filter is "Erreur" and the user switches Affichage from "Liste" to "Album"
- **THEN** the page SHALL show the same filtered titles as cards, with the same filters still applied

#### Scenario: Switching back to Liste
- **WHEN** the user switches Affichage from "Album" to "Liste"
- **THEN** the same titles SHALL be rendered as rows, in the same order

### Requirement: Titres Control
The Playlist page SHALL offer a "Titres" segmented control with two options, "En vrac" and "Par série". "En vrac" SHALL show one entry per processed item, so every episode appears on its own. "Par série" SHALL show one entry per series that gathers its processed episodes, and one entry per movie.

#### Scenario: En vrac lists every episode
- **WHEN** a series has nine processed episodes and Titres is "En vrac"
- **THEN** nine separate entries for that series SHALL be shown

#### Scenario: Par série gathers the episodes
- **WHEN** the same series is shown with Titres set to "Par série"
- **THEN** a single entry for the series SHALL be shown, reporting nine episodes

#### Scenario: Movies are unaffected
- **WHEN** Titres is switched between "En vrac" and "Par série"
- **THEN** each movie SHALL remain a single entry in both modes

### Requirement: Day Organisation In Every Combination
When entries are ordered by processing date, in every combination of Affichage and Titres, the page SHALL place a low-emphasis day header above the first entry of each calendar day, labelled "Aujourd'hui", "Hier" or the full date, as specified by `playlist-import-date-grouping`. In "Par série", an entry SHALL be placed under the day of its most recent activity.

#### Scenario: Album shows day headers
- **WHEN** Affichage is "Album", Titres is "En vrac" and items were processed today and the day before
- **THEN** a header "Aujourd'hui" SHALL precede the cards of today and a header "Hier" SHALL precede the cards of yesterday

#### Scenario: Series under its latest day
- **WHEN** a series received episodes yesterday and one episode today and Titres is "Par série"
- **THEN** the series entry SHALL appear once, under "Aujourd'hui"

#### Scenario: Count per day
- **WHEN** a day header is shown
- **THEN** it SHALL display the number of entries of that day

### Requirement: M3U Group Is Not A Layout Axis
The page SHALL NOT arrange, section or label entries by their M3U `group_title`. The group title MAY remain a search filter and a field in the details panel, and SHALL NOT appear on cards or in the primary columns of rows.

#### Scenario: Cards omit the group title
- **WHEN** an item whose group title is "VOD Movies" is rendered as a card
- **THEN** the text "VOD Movies" SHALL NOT appear on the card

#### Scenario: Group title still searchable
- **WHEN** the user filters by group title in the advanced filters
- **THEN** only items of matching groups SHALL be listed, still organised by day

### Requirement: Sort Is Locked In Par Série
When Titres is "Par série", the entries SHALL always be ordered by most recent activity, newest first, and the sort control SHALL be disabled with an explanation of why. When Titres is "En vrac", the sort control SHALL offer "Derniers traités" (default) and "Titre A → Z"; with "Titre A → Z" no day header SHALL be shown.

#### Scenario: Sort control disabled in Par série
- **WHEN** the user selects Titres "Par série"
- **THEN** the sort control SHALL be disabled and SHALL expose the reason

#### Scenario: Alphabetical order hides day headers
- **WHEN** Titres is "En vrac" and the user selects "Titre A → Z"
- **THEN** entries SHALL be ordered alphabetically with no day headers

#### Scenario: Returning to the recent order restores headers
- **WHEN** the user selects "Derniers traités" again
- **THEN** day headers SHALL be displayed again

### Requirement: Series Card In Album
In Album with Titres "Par série", a series SHALL be rendered as a stacked card (visibly layered) showing its title, an aggregated state badge when at least one episode has a state other than processed, its number of episodes and its season range (for example "S04", or "S01–S03"). When not all its episodes are downloaded, the card SHALL show the share of downloaded episodes.

#### Scenario: Card information
- **WHEN** a series of nine episodes in season 4 is rendered
- **THEN** the card SHALL read "9 ép." and "S04" and be visibly stacked

#### Scenario: Partial completion is visible
- **WHEN** eight of nine episodes are downloaded
- **THEN** the card SHALL show a progress indication of eight ninths

### Requirement: Title Panel In Album
Activating a series or movie card SHALL open one side panel (a bottom sheet on mobile) that presents the work before its occurrences: the title, year, season range, downloaded count and aggregated state, then its TMDB metadata (poster, genres, synopsis, ratings, external links), then what the latest processing run brought: the episodes of a series or the files of a movie, with their label, resolution, time and state badge. Activating an episode or file SHALL disclose its actions, pipeline state and M3U origin inside the same panel, one at a time. A lone episode or file SHALL start disclosed. A group without a TMDB association SHALL list its items without a metadata section.

#### Scenario: Opening a series
- **WHEN** the user activates the card of a series with nine episodes
- **THEN** a panel SHALL open with the series metadata followed by nine episodes

#### Scenario: Opening an episode
- **WHEN** the user activates an episode in the panel
- **THEN** its details SHALL be shown beneath it and the series metadata SHALL remain in the panel

#### Scenario: Opening a movie with a single file
- **WHEN** the user activates the card of a movie with one file in its latest run
- **THEN** the panel SHALL show the movie metadata followed by that file's actions and details

#### Scenario: Closing
- **WHEN** the user presses Escape or the close control
- **THEN** the panel SHALL close and focus SHALL return to the page

### Requirement: Series Row In Liste
In Liste with Titres "Par série", a series SHALL be a row that expands and collapses in place on activation, indented episode rows appearing below it; the row SHALL show the episode count, season range and aggregated state badge, and SHALL expose its expanded state to assistive technology. Activating an episode row SHALL open its details panel without collapsing the series.

#### Scenario: Expanding a series row
- **WHEN** the user activates a collapsed series row
- **THEN** its episode rows SHALL appear beneath it and the row SHALL report itself as expanded

#### Scenario: Keyboard operation
- **WHEN** a series row has focus and the user presses Enter
- **THEN** it SHALL toggle exactly as with a click, and focus SHALL stay on the row

### Requirement: Persistence Of The Controls
The Affichage and Titres choices SHALL be reflected in the page URL and persisted in the browser, the URL taking precedence on load. The existing persisted Titres value ("items" or "grouped") SHALL keep its meaning, so that a user's previous choice survives the upgrade.

#### Scenario: URL restores the state
- **WHEN** the page is opened with a URL requesting Album and Par série
- **THEN** the page SHALL render that combination

#### Scenario: Previous grouped preference survives
- **WHEN** a user whose stored view was "grouped" opens the page after the upgrade
- **THEN** Titres SHALL be "Par série"

### Requirement: Mobile Behaviour
Below the mobile breakpoint, Album SHALL render two cards per row and Liste SHALL render the existing stacked item cards. The controls SHALL be arranged on rows that never overflow horizontally from 360px width, and the day headers, title panel and episode details SHALL remain reachable.

#### Scenario: Two columns on a phone
- **WHEN** Affichage is "Album" on a 390px wide viewport
- **THEN** cards SHALL be laid out in two columns without horizontal scrolling

#### Scenario: Controls fit
- **WHEN** the Playlist page is displayed at 360px width
- **THEN** every control SHALL be fully visible and operable without horizontal scrolling
