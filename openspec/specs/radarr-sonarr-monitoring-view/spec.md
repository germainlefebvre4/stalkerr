# radarr-sonarr-monitoring-view Specification

## Purpose

Give users a dedicated view of what Radarr and Sonarr currently monitor, and whether the local M3U playlist already has a matching entry for each item, so they no longer have to infer this from CLI output.

## Requirements

### Requirement: Dedicated Radarr/Sonarr monitoring tab
The frontend SHALL provide a tab, separate from the existing Playlist tab, dedicated to displaying Radarr-monitored movies and Sonarr-monitored series with their playlist-match status.

#### Scenario: Tab is reachable from the main navigation
- **WHEN** the user opens the application
- **THEN** a tab for Radarr/Sonarr monitoring SHALL be available alongside the existing tabs (Playlist, etc.)

### Requirement: Radarr/Sonarr tab organizes content into three sub-tabs
The Radarr/Sonarr monitoring tab SHALL organize its content into three sub-tabs: Résumé, Radarr, and Sonarr. Only one sub-tab's content SHALL be visible at a time. The selected sub-tab SHALL persist across a page refresh. The Radarr and Sonarr sub-tab triggers SHALL each display their respective solution's icon alongside their text label; the Résumé sub-tab trigger SHALL display a text label only. The sub-tab switcher SHALL remain reachable on mobile-width viewports, independent of the app's top-level navigation.

#### Scenario: Sub-tabs are reachable within the monitoring tab
- **WHEN** the user opens the Radarr/Sonarr monitoring tab
- **THEN** three sub-tabs SHALL be available: Résumé, Radarr, Sonarr

#### Scenario: Radarr sub-tab shows the Films section
- **WHEN** the user selects the Radarr sub-tab
- **THEN** the Films section (movies table, pagination, search field) SHALL be displayed, and the Séries section and Résumé content SHALL NOT be displayed

#### Scenario: Sonarr sub-tab shows the Séries section
- **WHEN** the user selects the Sonarr sub-tab
- **THEN** the Séries section (series table, pagination, search field) SHALL be displayed, and the Films section and Résumé content SHALL NOT be displayed

#### Scenario: Selected sub-tab survives a page refresh
- **WHEN** the user selects the Radarr or Sonarr sub-tab and then refreshes the page
- **THEN** the same sub-tab SHALL remain selected after the page reloads

#### Scenario: Radarr and Sonarr sub-tabs display their solution's icon
- **WHEN** the Radarr/Sonarr monitoring tab is displayed
- **THEN** the Radarr sub-tab trigger SHALL display the Radarr icon next to its label, and the Sonarr sub-tab trigger SHALL display the Sonarr icon next to its label

#### Scenario: Sub-tab switcher is usable on mobile
- **WHEN** the user opens the Radarr/Sonarr monitoring tab on a mobile-width viewport
- **THEN** the user SHALL be able to switch between the Résumé, Radarr, and Sonarr sub-tabs, using a control distinct from the app's bottom tab-bar navigation

### Requirement: Search field filters the Radarr movies table by title
The Radarr sub-tab SHALL provide a search field that filters the movies table by title across the entire monitored catalog, not only the currently loaded page.

#### Scenario: Entering a search term filters results
- **WHEN** the user types a search term into the Radarr search field
- **THEN** the table SHALL update to show only movies whose title matches the term, re-paginated from the first page

#### Scenario: Search term matches nothing
- **WHEN** the search term matches no monitored movie
- **THEN** the table SHALL display an empty-results state rather than an error

#### Scenario: Clearing the search term restores the full list
- **WHEN** the user clears the search field
- **THEN** the table SHALL return to showing the full paginated, unfiltered list

### Requirement: Match-status filter control on the Films section
The Radarr sub-tab SHALL provide a match-status filter control (All / Matched / No match) that filters the Films table by playlist match status across the entire monitored catalog, applied before pagination. The selected filter SHALL persist across a page refresh, following the same URL-persistence pattern already used for the sub-tab selection.

#### Scenario: Filtering to unmatched movies
- **WHEN** the user selects "No match" in the Films filter control
- **THEN** the table SHALL update to show only movies with no playlist match, re-paginated from the first page

#### Scenario: Filtering to matched movies
- **WHEN** the user selects "Matched" in the Films filter control
- **THEN** the table SHALL update to show only movies with a playlist match, re-paginated from the first page

#### Scenario: Filter persists across a page refresh
- **WHEN** the user selects a match-status filter and then refreshes the page
- **THEN** the same filter SHALL remain selected and applied after the page reloads

#### Scenario: Filter combined with search
- **WHEN** the user has both a search term and a match-status filter active
- **THEN** the table SHALL show only movies satisfying both constraints

#### Scenario: Selecting "All" restores the unfiltered list
- **WHEN** the user selects "All" in the Films filter control
- **THEN** the table SHALL return to showing every monitored movie regardless of match status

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

### Requirement: Occurrence count column in the Films table
The Films table SHALL include a column showing each movie's total playlist occurrence count, counting every matching playlist entry including duplicates at different resolutions or qualities.

#### Scenario: Movie with multiple quality occurrences
- **WHEN** a matched movie has several playlist occurrences in different resolutions
- **THEN** the Occurrences column SHALL display the total count of those occurrences

#### Scenario: Unmatched movie shows zero occurrences
- **WHEN** a movie has no playlist match
- **THEN** the Occurrences column SHALL display 0

### Requirement: Search field filters the Sonarr series table by title
The Sonarr sub-tab SHALL provide a search field that filters the series table by title across the entire monitored catalog, not only the currently loaded page.

#### Scenario: Entering a search term filters results
- **WHEN** the user types a search term into the Sonarr search field
- **THEN** the table SHALL update to show only series whose title matches the term, re-paginated from the first page

#### Scenario: Search term matches nothing
- **WHEN** the search term matches no monitored series
- **THEN** the table SHALL display an empty-results state rather than an error

#### Scenario: Clearing the search term restores the full list
- **WHEN** the user clears the search field
- **THEN** the table SHALL return to showing the full paginated, unfiltered list

### Requirement: Match-status filter control on the Séries section
The Sonarr sub-tab SHALL provide a match-status filter control (All / Matched / No match) that filters the Séries table by whether a series has at least one matched monitored episode, applied before pagination. The selected filter SHALL persist across a page refresh, following the same URL-persistence pattern already used for the sub-tab selection.

#### Scenario: Filtering to series with no matched episodes
- **WHEN** the user selects "No match" in the Séries filter control
- **THEN** the table SHALL update to show only series with zero matched monitored episodes, re-paginated from the first page

#### Scenario: Filtering to series with at least one matched episode
- **WHEN** the user selects "Matched" in the Séries filter control
- **THEN** the table SHALL update to show only series with at least one matched monitored episode, re-paginated from the first page

#### Scenario: Filter persists across a page refresh
- **WHEN** the user selects a match-status filter and then refreshes the page
- **THEN** the same filter SHALL remain selected and applied after the page reloads

#### Scenario: Filter combined with search
- **WHEN** the user has both a search term and a match-status filter active
- **THEN** the table SHALL show only series satisfying both constraints

#### Scenario: Selecting "All" restores the unfiltered list
- **WHEN** the user selects "All" in the Séries filter control
- **THEN** the table SHALL return to showing every monitored series regardless of match status

### Requirement: Occurrence count column in the Séries table
The Séries table SHALL include a column showing each series' total playlist occurrence count, aggregated across all of its monitored episodes and counting every matching playlist entry including duplicates at different resolutions or qualities.

#### Scenario: Series with matched episodes having multiple occurrences
- **WHEN** a series has several monitored episodes, each with one or more playlist occurrences
- **THEN** the Occurrences column SHALL display the sum of occurrences across all of that series' monitored episodes

#### Scenario: Series with no matched episodes shows zero occurrences
- **WHEN** a series has zero monitored episodes with a playlist match
- **THEN** the Occurrences column SHALL display 0

### Requirement: Résumé sub-tab shows matched-vs-monitored summaries for both services
The Résumé sub-tab SHALL display, for both Radarr and Sonarr, the total number of monitored items and how many of them are matched vs. unmatched in the local playlist, computed across the full monitored catalog (for Sonarr, a series counts as matched when at least one of its monitored episodes has a playlist match). Each service's card SHALL display that service's existing brand icon alongside a status badge reflecting whether it loaded successfully or reported an error, matching the same status-badge, hero-metric, and progress-bar presentation used by the Home dashboard's Radarr/Sonarr summary card. Both the Radarr and Sonarr cards SHALL render their matched-vs-monitored ratio as a progress bar alongside the numeric counts.

#### Scenario: Radarr summary shows full-catalog matched/unmatched counts
- **WHEN** the user opens the Résumé sub-tab
- **THEN** it SHALL display the total count of Radarr-monitored movies as the card's hero metric, the count of those matched vs. unmatched, a matched-ratio progress bar, and a success-styled status badge alongside the Radarr icon, reflecting the entire monitored catalog

#### Scenario: Sonarr summary shows full-catalog matched/unmatched counts
- **WHEN** the user opens the Résumé sub-tab
- **THEN** it SHALL display the total count of Sonarr-monitored series as the card's hero metric, the count of those with at least one matched monitored episode vs. those with none, a matched-ratio progress bar, and a success-styled status badge alongside the Sonarr icon, reflecting the entire monitored catalog

#### Scenario: One summary source failing does not block the other
- **WHEN** the Radarr summary data fails to load
- **THEN** the Sonarr summary count SHALL still display normally with its own status badge, and vice versa

#### Scenario: A failing section shows a failure-styled status badge
- **WHEN** either the Radarr or the Sonarr summary section fails to load
- **THEN** that section's card SHALL display a failure-styled status badge alongside its existing error message, without affecting the other section's status badge

### Requirement: Résumé cards navigate to their detailed sub-tab
The Résumé sub-tab's Radarr card and Sonarr card SHALL each act as a navigation control to their respective detailed sub-tab. Clicking anywhere on the Radarr card SHALL switch the active sub-tab to Radarr. Clicking anywhere on the Sonarr card SHALL switch the active sub-tab to Sonarr. Both cards SHALL present a visual affordance (e.g. hover and cursor feedback) indicating they are interactive.

#### Scenario: Clicking the Films (Radarr) card opens the Radarr sub-tab
- **WHEN** the user is on the Résumé sub-tab and clicks the "Films (Radarr)" card
- **THEN** the active sub-tab switches to Radarr, showing the detailed Films list

#### Scenario: Clicking the Séries (Sonarr) card opens the Sonarr sub-tab
- **WHEN** the user is on the Résumé sub-tab and clicks the "Séries (Sonarr)" card
- **THEN** the active sub-tab switches to Sonarr, showing the detailed Séries list

#### Scenario: Card hover indicates interactivity
- **WHEN** the user hovers over the Radarr or Sonarr card on the Résumé sub-tab
- **THEN** the card shows a visual affordance (e.g. cursor pointer and/or hover styling) indicating it can be clicked

### Requirement: Manual refresh per section
Each section (Films, Séries) SHALL only fetch data from its backend endpoint when the user explicitly triggers a refresh action for that section (initial load counts as one such trigger); the view SHALL NOT poll or auto-refresh in the background.

#### Scenario: Refresh action re-fetches only its own section
- **WHEN** the user triggers the refresh action in the Films section
- **THEN** only the Films section SHALL re-fetch and update; the Séries section SHALL remain unchanged until its own refresh is triggered

#### Scenario: No background polling
- **WHEN** the tab remains open without user interaction
- **THEN** neither section SHALL issue additional fetch requests on its own

### Requirement: Independent error handling per section
A failure to load one section SHALL NOT prevent the other section from loading or displaying its own data.

#### Scenario: Radarr unavailable, Sonarr available
- **WHEN** the Films section's request fails (upstream unavailable or misconfigured)
- **THEN** the Films section SHALL display an error state local to itself while the Séries section loads and displays normally, independent of the Films section's state

#### Scenario: Retry after failure
- **WHEN** a section is in an error state
- **THEN** the user SHALL be able to trigger that section's refresh action again to retry, without reloading the page or affecting the other section

### Requirement: Selecting a series shows per-episode breakdown
Selecting a series row from the aggregated Séries list SHALL open a sidepanel displaying the per-episode match detail underlying that series' aggregate ratio, with each monitored episode's season and episode number formatted as zero-padded two-digit numbers separated by a space (e.g. "S01 E01"). Episodes SHALL be grouped by season into collapsible sections, collapsed by default, each showing the matched/total ratio of monitored episodes within that season. At most one season section SHALL be expanded at a time; expanding a season SHALL collapse any other expanded season.

#### Scenario: Selecting a series shows per-episode breakdown grouped by season
- **WHEN** the user selects a series row from the aggregated Séries list
- **THEN** the sidepanel SHALL display the per-episode match detail underlying that series' aggregate ratio, grouped into per-season sections, with each monitored episode's season and episode number formatted as zero-padded two-digit numbers separated by a space (e.g. "S01 E01")

#### Scenario: Season sections are collapsed by default and show their stats
- **WHEN** the sidepanel opens for a selected series
- **THEN** every season section SHALL be collapsed, and each SHALL display the count of monitored episodes matched in the playlist over the total count of monitored episodes for that season

#### Scenario: Expanding a season collapses the previously expanded season
- **WHEN** the user expands a season section while another season section is already expanded
- **THEN** the previously expanded season SHALL collapse and only the newly selected season's episodes SHALL be visible

### Requirement: Sidepanel shows matched playlist occurrences for a selected item
Selecting a movie or series row SHALL open a sidepanel showing the matched local metadata (when matched) and the list of matching playlist occurrences (at least resolution, processing status, and download status per occurrence, with processing status and download status shown as two separate statuses rather than a single combined pipeline state), including already-downloaded occurrences. Each occurrence row SHALL be selectable to open the full media detail drawer for that specific occurrence (see "Selecting an occurrence opens the full media detail drawer"). On mobile-width viewports, occurrence and episode tables within the sidepanel SHALL render as a mobile-appropriate list layout instead of the fixed-width desktop table.

#### Scenario: Selecting a matched movie
- **WHEN** the user selects a movie that has a playlist match
- **THEN** the sidepanel SHALL display the matched local metadata and every playlist occurrence found for it, regardless of pipeline state

#### Scenario: Selecting an unmatched movie
- **WHEN** the user selects a movie with no playlist match
- **THEN** the sidepanel SHALL clearly indicate no playlist match was found, without displaying an error

#### Scenario: Selecting a series shows per-episode breakdown
- **WHEN** the user selects a series row from the aggregated Séries list
- **THEN** the sidepanel SHALL display the per-episode match detail underlying that series' aggregate ratio, with each monitored episode's season and episode number formatted as zero-padded two-digit numbers separated by a space (e.g. "S01 E01")

#### Scenario: Occurrence row shows separate processing and download status
- **WHEN** a matched movie's occurrence row is displayed in the sidepanel
- **THEN** the row SHALL show its processing status and its download status as two distinct, independently visible statuses rather than a single combined state

#### Scenario: Sidepanel tables adapt to mobile viewports
- **WHEN** the sidepanel is displayed on a mobile-width viewport
- **THEN** its occurrence and episode tables SHALL render as a mobile-appropriate list layout instead of the fixed-width desktop table, without requiring horizontal scrolling to read a row

### Requirement: Selecting an occurrence opens the full media detail drawer
Selecting a playlist occurrence row (a movie's occurrence, or one of a series episode's occurrences after expanding it) SHALL open the same media detail drawer used by the Playlist tab for that occurrence - TMDB metadata, pipeline state, M3U provenance, raw line and stream URL, the "Associate" action, and the force-download action - rather than only the resolution/state summary shown in the occurrences list.

#### Scenario: Opening a movie occurrence's detail
- **WHEN** the user selects an occurrence row in a matched movie's sidepanel
- **THEN** the full media detail drawer SHALL open for that occurrence, including its "Associate" action and its force-download action if eligible

#### Scenario: Detail drawer stacks beside the occurrences sidepanel on desktop
- **WHEN** the media detail drawer is opened from the occurrences sidepanel on a viewport at least 1200px wide
- **THEN** the detail drawer SHALL appear as an additional panel positioned immediately to the left of the occurrences sidepanel, with both panels visible and the occurrences sidepanel unchanged
- **AND** the detail drawer SHALL fit entirely inside the viewport, narrowing to the width the occurrences sidepanel leaves

#### Scenario: Detail drawer covers the occurrences sidepanel on a narrow desktop
- **WHEN** the media detail drawer is opened from the occurrences sidepanel on a viewport wider than the mobile breakpoint and narrower than 1200px
- **THEN** the detail drawer SHALL cover the occurrences sidepanel from the right edge, and closing it SHALL reveal the occurrences sidepanel again

#### Scenario: Detail view replaces the sidepanel on mobile
- **WHEN** the media detail drawer is opened from the occurrences sidepanel on a mobile-width viewport
- **THEN** the detail view SHALL replace the occurrences sidepanel's content in place, and the user SHALL be able to return to the occurrences list from it

#### Scenario: Associate action available from the Radarr/Sonarr detail drawer
- **WHEN** the user opens the media detail drawer from the Radarr/Sonarr tab's occurrences sidepanel
- **THEN** the "Associate" action SHALL be present and functional, letting the user correct or confirm the occurrence's TMDB match without leaving the Radarr/Sonarr tab

### Requirement: Séries episode rows expand to reveal their occurrences
Each monitored-episode row in the Séries sidepanel SHALL be expandable to reveal that episode's own playlist occurrences (at least resolution, processing status, and download status per occurrence, with processing status and download status shown as two separate statuses rather than a single combined pipeline state), mirroring the Films occurrence list, before any occurrence can be selected to open the full media detail drawer. At most one episode row SHALL be expanded at a time; expanding an episode SHALL collapse any other expanded episode. An expanded episode row SHALL be visually distinguishable from collapsed episode rows. The occurrences revealed by an expanded episode SHALL be visually distinguishable from the episode rows above and below them, so that an occurrence cannot be mistaken for the next episode row.

#### Scenario: Expanding a matched episode
- **WHEN** the user selects an episode row that has one or more matching playlist occurrences
- **THEN** the row SHALL expand to list each of its occurrences, and each listed occurrence SHALL be selectable to open the full media detail drawer

#### Scenario: Expanding an unmatched episode
- **WHEN** the user selects an episode row that has no matching playlist occurrences
- **THEN** the row SHALL indicate it has no occurrences rather than expanding to an empty or misleading list

#### Scenario: Expanded episode's occurrence row shows separate processing and download status
- **WHEN** an episode row is expanded to reveal its occurrences
- **THEN** each listed occurrence SHALL show its processing status and its download status as two distinct, independently visible statuses rather than a single combined state

#### Scenario: Expanded episode row is visually distinguishable from other rows
- **WHEN** an episode row is expanded
- **THEN** that row SHALL be styled differently from collapsed episode rows, so the user can tell which episode is currently open

#### Scenario: Expanding a different episode collapses the previous one
- **WHEN** the user selects an episode row while another episode row is already expanded
- **THEN** the previously expanded episode SHALL collapse and only the newly selected episode's occurrences SHALL be visible

#### Scenario: Occurrences of an expanded episode are not mistaken for the next episode row
- **WHEN** an episode row is expanded to reveal its occurrences
- **THEN** the occurrences SHALL be visually separated (e.g. indentation, spacing, distinct styling) from both the expanded episode row and the next episode row, rather than sharing the same row styling and sitting directly adjacent to it

### Requirement: Suivi and Fichier filter controls on the Films section
The Radarr sub-tab SHALL provide two independent multi-select filter controls, Suivi (Surveillé, Non surveillé) and Fichier (Téléchargé, Absent), that filter the Films table across the entire catalog before pagination, separately from the match-status filter. Values within one control combine as OR, the two controls combine as AND. Suivi SHALL default to Surveillé and Fichier to no selection (no restriction). Both selections SHALL persist across a page refresh via the URL.

#### Scenario: Default selection preserves today's view
- **WHEN** the user opens the Films section without having chosen any filter before
- **THEN** only Surveillé SHALL be selected in Suivi, Fichier SHALL have no selection, and the table SHALL show the same movies it showed before this change

#### Scenario: Filtering on downloaded movies
- **WHEN** the user selects only "Téléchargé" in Fichier
- **THEN** the table SHALL show only movies for which Radarr already has a file, re-paginated from the first page

#### Scenario: Both Suivi values selected
- **WHEN** the user selects both Surveillé and Non surveillé
- **THEN** the table SHALL show monitored and unmonitored movies alike

#### Scenario: Unmonitored movies that are downloaded
- **WHEN** the user selects Non surveillé in Suivi and Téléchargé in Fichier
- **THEN** the table SHALL show only unmonitored movies that Radarr already has a file for

#### Scenario: Filters combine with the match-status filter
- **WHEN** a Suivi/Fichier selection and a match-status selection are both active
- **THEN** the table SHALL show only movies satisfying all of them

#### Scenario: Selection persists across a page refresh
- **WHEN** the user changes the Suivi or Fichier selection and then refreshes the page
- **THEN** the same selections SHALL remain applied after the page reloads

#### Scenario: Obsolete URL value falls back to the default
- **WHEN** the page is opened with a URL carrying the retired `missing` value in the Suivi selection
- **THEN** the control SHALL fall back to its default (Surveillé) instead of failing

### Requirement: Suivi and Fichier filter controls on the Séries section
The Sonarr sub-tab SHALL provide two independent multi-select filter controls, Suivi (Surveillé, Non surveillé) and Fichier (Téléchargé, Partiel, Absent), that filter the Séries table across the entire catalog before pagination, separately from the match-status filter. Values within one control combine as OR, the two controls combine as AND. Suivi SHALL default to Surveillé and Fichier to no selection. Both selections SHALL persist across a page refresh via the URL.

#### Scenario: Default selection preserves today's view
- **WHEN** the user opens the Séries section without having chosen any filter before
- **THEN** only Surveillé SHALL be selected in Suivi, Fichier SHALL have no selection, and the table SHALL show the same series it showed before this change

#### Scenario: Filtering on partially downloaded series
- **WHEN** the user selects only "Partiel" in Fichier
- **THEN** the table SHALL show only series with some but not all aired episodes downloaded, re-paginated from the first page

#### Scenario: Several Fichier values
- **WHEN** the user selects "Partiel" and "Absent" in Fichier
- **THEN** the table SHALL show series whose file state is either Partiel or Absent

#### Scenario: Filters combine with the match-status filter
- **WHEN** a Suivi/Fichier selection and a match-status selection are both active
- **THEN** the table SHALL show only series satisfying all of them

#### Scenario: Selection persists across a page refresh
- **WHEN** the user changes the Suivi or Fichier selection and then refreshes the page
- **THEN** the same selections SHALL remain applied after the page reloads

#### Scenario: Obsolete URL value falls back to the default
- **WHEN** the page is opened with a URL carrying the retired `missing` value in the Suivi selection
- **THEN** the control SHALL fall back to its default (Surveillé) instead of failing

### Requirement: Manquants shortcut on both filter groups
Both the Films and Séries sections SHALL offer a one-click "Manquants" shortcut next to their Suivi and Fichier controls that sets Suivi to Surveillé only and Fichier to Absent and Partiel (Absent only for Films), replacing the current selections.

#### Scenario: Activating the shortcut on Séries
- **WHEN** the user clicks "Manquants" in the Séries section
- **THEN** Suivi SHALL be set to Surveillé only, Fichier to Partiel and Absent, and the table SHALL show monitored series that are not fully downloaded, re-paginated from the first page

#### Scenario: Activating the shortcut on Films
- **WHEN** the user clicks "Manquants" in the Films section
- **THEN** Suivi SHALL be set to Surveillé only, Fichier to Absent, and the table SHALL show monitored movies Radarr has no file for

#### Scenario: Shortcut reflects the current selection
- **WHEN** the current selections equal the shortcut's selections
- **THEN** the shortcut SHALL appear active

### Requirement: Fichier badge uses an actionability-aware color
Wherever a movie, series, or episode shows its Fichier state, the badge SHALL read Téléchargé, Partiel, or Absent. Téléchargé SHALL be green and Partiel orange. Absent SHALL be red when the item is monitored and neutral grey when it is not. A series Partiel badge SHALL also show the downloaded/aired ratio (e.g. 18/28).

#### Scenario: Absent and monitored
- **WHEN** a monitored movie has no file
- **THEN** its Fichier badge SHALL read Absent and be red

#### Scenario: Absent and unmonitored
- **WHEN** an unmonitored movie has no file
- **THEN** its Fichier badge SHALL read Absent and be neutral grey

#### Scenario: Series partially downloaded
- **WHEN** a series has 18 of 28 aired episodes downloaded
- **THEN** its Fichier badge SHALL read Partiel, be orange, and show 18/28

#### Scenario: Downloaded item
- **WHEN** an item's file state is downloaded
- **THEN** its Fichier badge SHALL read Téléchargé and be green, whether or not it is monitored

### Requirement: Sidepanel header shows the selected item's Suivi and Fichier
The sidepanel opened for a selected movie or series SHALL display that item's Suivi (Surveillé or Non surveillé) and Fichier badge in the line under the title of its header, with the table's wording and colour meanings, as solid status badges readable over a poster.

#### Scenario: Sidepanel header for a movie
- **WHEN** the user selects a movie row and its sidepanel opens
- **THEN** the header SHALL display that movie's Suivi and Fichier badges alongside its title and year

#### Scenario: Sidepanel header for a series
- **WHEN** the user selects a series row and its sidepanel opens
- **THEN** the header SHALL display, alongside its title and year, the monitored season range, the number of episodes downloaded out of those aired, and that series' Suivi and Fichier badges (without repeating the ratio)

### Requirement: Sidepanel header presents the title whether or not the playlist holds it
The header of the movie or series sidepanel SHALL show the same presentation as the Playlist title panel: genres, synopsis, ratings, external links and TMDB id. A title with no playlist match SHALL be described from TMDB in the configured language, and SHALL keep its title, year and badges when TMDB is disabled or does not answer in time.

#### Scenario: Movie absent from the playlist
- **WHEN** the user opens the sidepanel of a movie with no playlist match and TMDB is available
- **THEN** the header SHALL show its genres, synopsis, ratings, external links and TMDB id

### Requirement: Episode rows display their own Suivi and Fichier
Each monitored-episode row in the Séries sidepanel's per-episode breakdown SHALL display its own Suivi and Fichier (Téléchargé or Absent) from Sonarr's per-episode state, in addition to its existing matched/unmatched playlist badge.

#### Scenario: Missing episode is distinguishable
- **WHEN** an episode row is shown for an episode monitored in Sonarr without a file there
- **THEN** the row SHALL display a red Absent Fichier badge distinct from its matched/unmatched playlist badge

#### Scenario: Downloaded episode
- **WHEN** an episode row is shown for an episode that has a file in Sonarr
- **THEN** the row SHALL display a green Téléchargé Fichier badge

### Requirement: Suivi and Fichier badges render as compact status dots on mobile viewports
On mobile-width viewports, every Suivi and Fichier badge (table row, mobile card, sidepanel header, episode row) SHALL render as a small colored status dot with a short label, following the compact-indicator convention already used by this tab's mobile summary cards, instead of the full-size text badge.

#### Scenario: Mobile card shows two compact indicators
- **WHEN** the Films or Séries section is displayed on a mobile-width viewport
- **THEN** each mobile list card SHALL show Suivi and Fichier as two compact colored dots with short labels, alongside its matched/unmatched badge, without overflowing or wrapping awkwardly

#### Scenario: Mobile episode row shows compact indicators
- **WHEN** the Séries sidepanel's per-episode breakdown is displayed on a mobile-width viewport
- **THEN** each episode row SHALL show its Suivi and Fichier as compact colored dots with short labels, alongside its matched/unmatched badge

### Requirement: Films section lists Radarr movies with match status, Suivi and Fichier
The tab SHALL include a Films section listing Radarr movies matching the active Suivi and Fichier filters (Surveillé and no Fichier restriction, by default - see "Suivi and Fichier filter controls on the Films section"), each showing at minimum its title, year, whether it has a matching entry in the local playlist, its Suivi (Surveillé or Non surveillé) and its Fichier (Téléchargé or Absent), with pagination controls.

#### Scenario: Matched vs unmatched movies are visually distinguishable
- **WHEN** the Films section is displayed
- **THEN** movies with a playlist match SHALL be visually distinguished from movies without one (e.g. a status badge)

#### Scenario: Suivi and Fichier are shown separately from the match badge
- **WHEN** the Films section is displayed
- **THEN** a movie's Suivi and Fichier SHALL each be shown as their own indicator (a Suivi column and a Fichier badge), distinct from the matched/unmatched badge and from each other

#### Scenario: Paginating the Films section
- **WHEN** the user navigates to another page in the Films section
- **THEN** the section SHALL request and display that page's movies with their match status

### Requirement: Séries section lists Sonarr series with aggregate match status, Suivi and Fichier
The tab SHALL include a Séries section listing Sonarr series matching the active Suivi and Fichier filters (Surveillé and no Fichier restriction, by default - see "Suivi and Fichier filter controls on the Séries section"), each showing at minimum its title, an aggregate ratio of matched vs. monitored episodes (e.g. "8/12"), its Suivi, and its Fichier (Téléchargé, Partiel or Absent), with pagination controls. Per-episode detail is not shown in this list view.

#### Scenario: Series aggregate ratio is displayed
- **WHEN** the Séries section is displayed
- **THEN** each series SHALL show the count of monitored episodes matched in the playlist over the total count of monitored episodes

#### Scenario: Fully matched series is distinguishable from partially or unmatched series
- **WHEN** a series has all monitored episodes matched, some matched, or none matched
- **THEN** the three cases SHALL be visually distinguishable from one another

#### Scenario: Suivi and Fichier are shown separately from the matched ratio
- **WHEN** the Séries section is displayed
- **THEN** a series' Suivi and Fichier SHALL each be shown as their own indicator, distinct from the matched-ratio badge and from each other

### Requirement: Filter bar groups controls by concern on Films and Séries
On both the Films and the Séries sections, the title search field SHALL sit alone on its own line, and below it the filter controls SHALL be arranged in labelled groups: a Radarr/Sonarr group (Suivi, Fichier, "Manquants") and a Playlist group (match-status, labelled "Correspondance"). All controls in the bar SHALL share the same height and visual style.

#### Scenario: Search field on its own line
- **WHEN** the user opens the Films or the Séries section
- **THEN** the search field SHALL be displayed alone on the first line of the filter area, with the filter groups on the line(s) below

#### Scenario: Groups are labelled
- **WHEN** the filter bar is displayed
- **THEN** the Suivi, Fichier and "Manquants" controls SHALL appear together under a Radarr/Sonarr group label, and the match-status control SHALL appear under a separate Playlist group label with its own "Correspondance" label

#### Scenario: Controls stay on one row when space allows
- **WHEN** the viewport is wide enough to hold the group controls
- **THEN** no dropdown SHALL stretch to a full row of its own

#### Scenario: Mobile layout
- **WHEN** the section is displayed on a mobile viewport
- **THEN** the search field SHALL take the full width and the filter controls SHALL wrap into a two-column layout without horizontal page scroll

#### Scenario: Filtering behavior is unchanged
- **WHEN** the user changes any control of the reorganised bar
- **THEN** the filtering semantics, defaults and URL persistence SHALL be identical to those before the reorganisation

### Requirement: Réinitialiser control restores the default filters
Both the Films and the Séries sections SHALL offer a "Réinitialiser" control in the filter bar that restores that section's Suivi to Surveillé only, Fichier to no selection, and match-status to "Tous", in a single update, and returns the table to its first page. It SHALL NOT alter the search field. It SHALL be disabled while the three filters already hold their default values.

#### Scenario: Resetting after changing filters
- **WHEN** the user has changed Suivi, Fichier or match-status in a section and clicks "Réinitialiser"
- **THEN** that section's Suivi SHALL be Surveillé only, Fichier SHALL have no selection, match-status SHALL be "Tous", and the table SHALL show the first page of the unfiltered-by-Fichier default view

#### Scenario: Reset is disabled at defaults
- **WHEN** a section's three filters already hold their default values
- **THEN** its "Réinitialiser" control SHALL be disabled

#### Scenario: Reset keeps the search term
- **WHEN** the user has typed a search term and clicks "Réinitialiser"
- **THEN** the search field SHALL keep its content and the search SHALL stay applied

#### Scenario: Reset is scoped to its own section
- **WHEN** the user clicks "Réinitialiser" in the Films section
- **THEN** the Séries section's filters SHALL be left unchanged

#### Scenario: Reset persists in the URL
- **WHEN** the user clicks "Réinitialiser" and then refreshes the page
- **THEN** the default filters SHALL remain applied after the page reloads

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
