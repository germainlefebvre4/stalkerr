# frontend-ihm-dashboard Specification

## Purpose
Defines the main frontend dashboard UI — the playlist table with filtering, sorting, and pagination, the real-time monitoring views for downloads and logs, media reorganization and pipeline reset actions, and consistent date/status-badge rendering across the interface.
## Requirements
### Requirement: Playlist View with Filtering
The frontend SHALL render a comprehensive M3U playlist item table allowing:
- Searching by media name (`tvg_name`).
- Filtering/searching by group title (`group_title`).
- Filtering by content type (`all`, `movies`, `tvshows`) via single-choice filter chips, the selected chip being exposed as pressed (`aria-pressed`).
- Filtering by processing state (`all`, `processed`, `pending`, `downloading`, `organizing`, `downloaded`, `failed`).
- Filtering by TMDB enrichment state (`all`, `yes`, `no`).
- Paginated navigation.
- Sorting by clicking any of the following column headers: media name, group/category, TMDB enrichment, pipeline state, created date, downloaded date. Clicking a header not currently sorted SHALL sort by that column ascending; clicking the currently-sorted header SHALL toggle between ascending and descending; the sorted header SHALL display a visual indicator of the active sort direction.

The frontend SHALL allow configuring the page size (10, 50, 100 entries per page), default to 10 entries, and persist this choice in the browser's `localStorage` under the key `stalkeer_playlist_limit`.

The frontend SHALL render an interactive pagination bar with page numbers, smart ellipsis (`...`) for navigation in large page counts, and quick jump buttons to the first (`<<`) and last (`>>`) pages, plus a direct "go to page" input allowing the user to type a page number and jump straight to it.

The frontend SHALL reflect the current page, page size, all active filters (media name search, group search, content type, TMDB enrichment, pipeline state), and the active sort column/direction in the browser URL's query string, and SHALL restore this exact state from the URL on page load or refresh.

#### Scenario: Filter items by Content Type, State, TMDB Enrichment and Search Title
- **WHEN** the user selects the "Movies" content chip, "Failed" status filter, "Non (Non Enrichi)" TMDB filter, types "Matrix" in the media name search, and types "ACTION" in the group search
- **THEN** the frontend SHALL fetch and display only playlist items of content type `movies`, in a `failed` state, not enriched by TMDB, whose media name contains "Matrix", and whose group contains "ACTION".

#### Scenario: Default to 10 entries per page with no stored preference
- **WHEN** the user opens the Playlist view for the first time, with no `stalkeer_playlist_limit` value in `localStorage` and no `limit` value in the URL query string
- **THEN** the frontend SHALL fetch and display 10 playlist items per page.

#### Scenario: Change page size configuration and persist preference
- **WHEN** the user selects "50" as the size from the page size dropdown
- **THEN** the frontend SHALL write "50" to `localStorage` under `stalkeer_playlist_limit`, reset the current page to 1, and fetch 50 playlist items from the backend API.

#### Scenario: Navigate with dynamic page numbers and range display
- **WHEN** the user clicks page "3" on the pagination bar
- **THEN** the frontend SHALL fetch and display the playlist items with the calculated offset, and render the record range indicator (e.g. "Affichage de 101 à 150 sur 1000 entrées").

#### Scenario: Jump directly to a chosen page number
- **WHEN** the user types "7" into the "go to page" input and confirms
- **THEN** the frontend SHALL navigate to page 7 (clamped to the valid page range) and fetch/display the corresponding playlist items.

#### Scenario: Restore pagination and filters from the URL after a refresh
- **WHEN** the user is viewing page 3 with an active content-type and state filter and a column sorted descending, and refreshes the browser
- **THEN** the frontend SHALL read the page, page size, filters, and sort column/direction from the URL query string and re-render the exact same filtered, sorted page, instead of resetting to page 1 with no filters and the default sort.

#### Scenario: Sort playlist table by a column header
- **WHEN** the user clicks the "Créé le" column header while no sort is active
- **THEN** the frontend SHALL request items sorted by `created_at` ascending, reset the current page to 1, and display an ascending sort indicator on that header.

#### Scenario: Toggle sort direction on repeated header click
- **WHEN** the user clicks a column header that is already the active ascending sort
- **THEN** the frontend SHALL request items sorted by the same column descending, reset the current page to 1, and display a descending sort indicator on that header.

#### Scenario: List the most recently downloaded items
- **WHEN** the user filters by pipeline state "downloaded" and clicks the "Téléchargé le" column header twice (to sort descending)
- **THEN** the frontend SHALL request items with `state=downloaded` sorted by `downloaded_at` descending, so the most recently downloaded items appear first.

#### Scenario: Selected content-type chip is indicated
- **WHEN** the user selects the "TV Shows" content-type chip
- **THEN** the frontend SHALL mark that chip as pressed, and no other content-type chip SHALL remain pressed

### Requirement: Playlist Filters Layout
The Playlist page SHALL use the filter bar shared by the list pages. The title search and the "Affichage" and "Titres" switches SHALL stay on the page at every width, and every filter SHALL apply as soon as it is changed.

At or above the mobile breakpoint, the content type and the processing state SHALL each be a labelled row of chips, followed by the sort list and a "More filters" disclosure. The disclosure SHALL reveal the TMDB enrichment chips and the group/category field. It SHALL start collapsed every time the Playlist tab is mounted, and its state SHALL NOT be persisted. Its header SHALL count only the filters it hides (TMDB enrichment and group) that are set to a non-default value.

Below the mobile breakpoint, the content type, processing state, TMDB enrichment, group/category and sort controls SHALL all be in a bottom sheet opened by a "Filters" button, with no nested disclosure. The button SHALL show the number of active filters (content type, processing state, TMDB enrichment, group), and each active filter SHALL also appear on the page as a chip that removes it. The sheet's "Reset" SHALL restore those four filters and SHALL NOT alter the title search or the sort.

#### Scenario: Secondary filters are collapsed on a wide screen
- **WHEN** the user opens the Playlist tab at or above the mobile breakpoint
- **THEN** the frontend SHALL show the content type, state and sort controls, and SHALL NOT show the TMDB enrichment or group controls until "More filters" is activated

#### Scenario: Hidden filters are counted
- **WHEN** the TMDB enrichment filter is `yes`, a group is entered, the state is `failed` and "More filters" is collapsed
- **THEN** the "More filters" header SHALL show a count of `2`

#### Scenario: Filters are in a sheet on mobile
- **WHEN** the user opens the Playlist tab on a mobile viewport with no active filters
- **THEN** the frontend SHALL show the title search, the "Filters" button without a count and both switches, followed immediately by the titles, and SHALL NOT show the filter controls until the button is activated

#### Scenario: Restored filters are visible on mobile
- **WHEN** the user opens the Playlist tab on a mobile viewport with a state filter of `failed` restored from the URL query string
- **THEN** the "Filters" button SHALL show a count of `1` and a removable chip SHALL name the state filter, with the sheet closed

#### Scenario: Removing a filter from its chip
- **WHEN** the user activates the chip of an active filter
- **THEN** that filter SHALL return to its default, the list SHALL reload from page 1, and focus SHALL move to the "Filters" button

### Requirement: Real-time Monitoring Dashboard
The frontend SHALL present dedicated tabs to display active downloads (incorporating file-size progress bars) and execution logs, using polling to automatically keep content fresh. The interface MUST employ visual shimmers on loading and progress indicators, and active pulsing indicators for the API health state. The frontend SHALL persist the active tab state in the browser's `localStorage`, reflect it in the URL query string under the `tab` parameter, and restore it upon page refresh (preferring the `tab` URL parameter when present, falling back to `localStorage` otherwise).

#### Scenario: Display active download progress bar and logs status
- **WHEN** the user navigates to the "Downloads" view
- **THEN** the frontend SHALL render active progress bars indicating the percentage of completion with animated gradient shimmer effects, and automatically re-fetch data every 5 seconds.

#### Scenario: Persist and restore active tab on refresh
- **WHEN** the user selects a tab and refreshes the browser page
- **THEN** the frontend SHALL write the selected tab name to `localStorage` and to the URL's `tab` query parameter upon switch, and read/restore it upon mount to activate the correct view.

#### Scenario: Restore active tab from a shared URL
- **WHEN** a user opens a URL containing `?tab=downloads` (regardless of what is stored in their `localStorage`)
- **THEN** the frontend SHALL activate the "Downloads" tab, taking the `tab` query parameter as authoritative over any previously stored `localStorage` value.

### Requirement: Modern Light-Themed Radix UI Dialog for File Re-organization
The frontend SHALL offer a modal dialog powered by Radix UI `Dialog` primitives that enables moving entire movie or TV show parent directories to a target directory.

#### Scenario: Confirm folder move from completed items
- **WHEN** the user clicks the "Déplacer ⇄" button on a completed item, selects a destination path, and confirms
- **THEN** the frontend SHALL issue a `POST` request to the media management move endpoint, display a success toast upon success, and refresh the UI state.

### Requirement: Pipeline Reset Action on Playlist
The frontend SHALL offer a "Réinitialiser ↻" button on each playlist table row for items that are processed, downloading, or failed. Clicking this button SHALL trigger a `POST` request to the appropriate backend endpoint (`/api/v1/movies/:id/reset` or `/api/v1/tvshows/:id/reset`).

#### Scenario: Trigger reset pipeline of a failed movie
- **WHEN** the user clicks the "Réinitialiser ↻" button on a failed movie row in the playlist table
- **THEN** the frontend SHALL send a `POST` request to `/api/v1/movies/:id/reset`, display a success toast on success, and refresh the playlist items list.

### Requirement: Playlist Creation Date Format
The frontend SHALL render the "Créé le" column of the playlist table using a fixed `DD/MM/YYYY` format with zero-padded day and month, independent of the browser's locale settings. The frontend SHALL render a new "Téléchargé le" column using the same fixed `DD/MM/YYYY` format when a playlist item has a non-null `downloaded_at`, and SHALL render a placeholder (e.g. "—") when `downloaded_at` is `null`.

#### Scenario: Display a creation date with zero-padded day and month
- **WHEN** a playlist item's `created_at` value corresponds to March 5th, 2026
- **THEN** the "Créé le" column SHALL display "05/03/2026".

#### Scenario: Display a downloaded date with zero-padded day and month
- **WHEN** a playlist item's `downloaded_at` value corresponds to March 5th, 2026
- **THEN** the "Téléchargé le" column SHALL display "05/03/2026".

#### Scenario: Display placeholder for items not yet downloaded
- **WHEN** a playlist item's `downloaded_at` is `null`
- **THEN** the "Téléchargé le" column SHALL display "—".

### Requirement: Pipeline State Visual Indicator
The frontend SHALL render the pipeline state badge (wherever the playlist item's `state` is displayed, including the playlist table and its details sidepanel) using a color that reflects whether the state represents success, an in-progress/waiting condition, or a failure:
- `processed` and `downloaded` SHALL use the success (green) style.
- `pending` SHALL use the pending/waiting (amber) style.
- `downloading` and `organizing` SHALL use the in-progress (blue) style.
- `failed` SHALL use the failure (red) style.

#### Scenario: Display a processed item with a success badge
- **WHEN** a playlist item has `state` equal to `processed`
- **THEN** the frontend SHALL render its state badge using the success (green) style, not the pending (amber) style.

#### Scenario: Display a pending item with a pending badge
- **WHEN** a playlist item has `state` equal to `pending`
- **THEN** the frontend SHALL render its state badge using the pending (amber) style.


