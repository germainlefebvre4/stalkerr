# frontend-suggestions-page Specification

## Purpose

Gives the dashboard a Suggestions page that highlights well-rated movies and TV shows among the processed playlist items, with the most recently processed ones in a tab of their own, shown as a list or as posters, and lets the user open any suggestion in the existing item details to download it.

## Requirements

### Requirement: Suggestions Tab
The frontend SHALL provide a Suggestions section as an additional top-level tab, next to the existing ones, on desktop and mobile. It SHALL follow the same tab rules as the other sections: selectable through the `tab` URL parameter, persisted as the active tab, and eligible as the startup tab.

#### Scenario: Opening the tab
- **WHEN** the user selects the Suggestions tab
- **THEN** the frontend SHALL show the Suggestions page and persist `suggestions` as the active tab like any other tab

#### Scenario: Deep link
- **WHEN** the dashboard is opened with `?tab=suggestions`
- **THEN** the Suggestions page SHALL be the active section

### Requirement: Mobile Bottom Bar Entry
Below the mobile breakpoint the Suggestions tab SHALL be present in the bottom tab bar, with every mobile-eligible tab still visible and tappable without horizontal scrolling.

#### Scenario: Six entries fit on a phone
- **WHEN** the viewport is narrower than the mobile breakpoint
- **THEN** the bottom bar SHALL show the Suggestions entry together with the other mobile-eligible tabs, each with a tappable area of at least 44px in height and no horizontal scroll

### Requirement: Media Type Selector
The page SHALL let the user choose to list movies, TV shows or both, defaulting to both, and SHALL remember the choice across sessions. Changing it SHALL reload the "Recently processed" zone and the ranked list for that selection and return the list to its first page.

#### Scenario: Switching to series
- **WHEN** the user selects TV shows
- **THEN** the zone and the ranked list SHALL show only TV shows and the list SHALL be on page 1

#### Scenario: Choice is remembered
- **WHEN** the user selected movies and reloads the dashboard
- **THEN** the Suggestions page SHALL open with movies selected

### Requirement: Section Tabs
The page SHALL show the "Recently processed" zone and the ranked list as two tabs, never both at once. The ranked list's tab SHALL be labelled after the ordering mode ("Best rated" or "Discoveries"), and each tab SHALL show the number of titles it holds, with no number while nothing is loaded yet. The page SHALL open on "Recently processed" the first time, and afterwards on the tab last consulted, remembered across sessions. Switching tabs SHALL NOT reload the titles.

#### Scenario: First visit
- **WHEN** the user opens the Suggestions page for the first time
- **THEN** the "Recently processed" tab SHALL be selected and both tabs SHALL show their number of titles

#### Scenario: Tab is remembered
- **WHEN** the user selected the ranked list's tab and reloads the dashboard
- **THEN** the Suggestions page SHALL open on that tab

### Requirement: Filters Per Tab
The media type SHALL apply to both tabs. The ordering mode and the genre and decade filters SHALL be offered on the ranked list's tab only, and SHALL keep their values while the other tab is selected.

#### Scenario: Filters of the recent tab
- **WHEN** the "Recently processed" tab is selected
- **THEN** the page SHALL offer the media type and SHALL NOT offer the ordering mode, the genre or the decade

#### Scenario: Coming back to the ranked list
- **WHEN** the user picked a genre, went to "Recently processed" and came back without changing the media type
- **THEN** the genre SHALL still be applied

### Requirement: Recently Processed Zone
The "Recently processed" tab SHALL contain the best-ranked titles processed in the last 7 days for the selected media type, as returned by the suggestions API with `recent=true`. When there is none, the tab SHALL remain, showing 0, and SHALL say that nothing new arrived in the last 7 days, with a control that leads to the ranked list. When there is no suggestion at all for the media type, the empty state for the type SHALL be shown instead.

#### Scenario: Zone shows recent titles
- **WHEN** recent eligible titles exist for the selected type
- **THEN** the tab SHALL list them, best-ranked first

#### Scenario: No recent title
- **WHEN** no eligible title was processed in the last 7 days
- **THEN** the tab SHALL explain it and offer to go to the ranked list

### Requirement: Ranked List
In its own tab the page SHALL show the ranked suggestions for the selected media type, best first, paginated using the existing pagination control, with the page changing on demand and no automatic reordering. A title SHALL appear in both the zone and the list when it qualifies for both.

#### Scenario: Browsing pages
- **WHEN** the user goes to page 2
- **THEN** the list SHALL show the next ranked titles, keeping the zone and the selector unchanged

### Requirement: Bounded List
The ranked list SHALL contain at most the number of titles the API reports in `total`, which is bounded by the API's maximum size (100 by default), and the pagination control SHALL page only within that bounded total.

#### Scenario: Bounded list
- **WHEN** the API reports a `total` of 100 for a catalogue of 16,000 eligible titles
- **THEN** the pagination SHALL offer 5 pages of 20 and no further page

### Requirement: List And Album Views
The page SHALL let the user show both tabs as a list or as an album of posters, defaulting to the list, and SHALL remember the choice across sessions. Switching SHALL NOT reload the titles or change the page of the ranked list.

#### Scenario: Default view
- **WHEN** the user opens the Suggestions page for the first time
- **THEN** the titles SHALL be shown as a list

#### Scenario: Switching to the album
- **WHEN** the user selects the album view
- **THEN** both tabs SHALL show posters, without a new request

#### Scenario: View is remembered
- **WHEN** the user selected the album view and reloads the dashboard
- **THEN** the Suggestions page SHALL open in the album view

### Requirement: Album Card Content
In the album view a card SHALL show the title's poster (or the title on its ink without one), its title, year and TMDB score, and the "Not interested" action, and a TV show SHALL be drawn as a stack. The media type, and the rank in a ranked list, SHALL be part of the card's accessible name although not shown.

#### Scenario: Card for a ranked TV show
- **WHEN** a TV show of the ranked list is shown in the album view
- **THEN** its card SHALL be a stack with its poster, title, year and score, and its accessible name SHALL include the TV show type and the rank

### Requirement: Suggestion Card Content
In the list view, each suggestion SHALL show its TMDB title and year, whether it is a movie or a TV show, its genres when known, and its TMDB score as a percentage with the number of votes. A card SHALL show the title's TMDB poster when it has one; without a poster, or if it fails to load, it SHALL show a slab in the title's ink. A card in a ranked list SHALL keep its rank visible over the poster.

#### Scenario: Card for a movie
- **WHEN** a movie suggestion is displayed
- **THEN** the card SHALL show its title, year, movie type, genres, TMDB score percentage and vote count

#### Scenario: Card with a poster
- **WHEN** a suggestion with a TMDB poster is displayed
- **THEN** the card SHALL show that poster

#### Scenario: Card without a poster
- **WHEN** a suggestion has no poster, or its poster fails to load
- **THEN** the card SHALL show the slab in the title's ink

### Requirement: Open Existing Details
Activating a card (click, tap or keyboard) SHALL open the existing item details sidepanel for the suggestion's representative item, with the same content and actions as elsewhere, including the force-download action. The card itself SHALL NOT offer a download control.

#### Scenario: Opening a suggestion
- **WHEN** the user activates a card
- **THEN** the item details sidepanel SHALL open for that card's representative item

#### Scenario: Downloading from the sidepanel
- **WHEN** the user queues a download from the sidepanel and later reloads the page
- **THEN** that title SHALL no longer be listed, as it is now possessed

### Requirement: Score Coverage Hint
While some eligible titles of the selected type have no stored score yet, the page SHALL tell the user how many titles are scored out of how many are eligible, so a partial ranking is not mistaken for a complete one. The hint SHALL disappear once all are scored.

#### Scenario: Scores still being computed
- **WHEN** the API reports 12,000 scored out of 16,000 eligible titles
- **THEN** the page SHALL show a hint stating 12,000 of 16,000 titles are scored

#### Scenario: Everything scored
- **WHEN** scored equals eligible
- **THEN** the hint SHALL NOT be shown

### Requirement: Library Unavailable Notice
When the API reports `unavailable` for a service relevant to the selected media type (Radarr for movies, Sonarr for TV shows, both for all), the page SHALL show a notice above the titles, on either tab, naming the affected service and stating that titles already in that library may appear in the list. The notice SHALL NOT be shown for a service that is `applied` or `not_configured`, nor for one that is unrelated to the selected media type.

#### Scenario: Radarr unavailable
- **WHEN** the response reports `library.radarr` as `unavailable`
- **THEN** the page SHALL show a notice naming Radarr and the list SHALL still be displayed

#### Scenario: Unrelated service unavailable
- **WHEN** movies are selected and the response reports `library.sonarr` as `unavailable` while Radarr is `applied`
- **THEN** the page SHALL NOT show a notice

#### Scenario: Nothing to correlate
- **WHEN** the response reports `not_configured` for a service
- **THEN** the page SHALL NOT show a notice for it

#### Scenario: Libraries read
- **WHEN** both statuses are `applied`
- **THEN** no library notice SHALL be shown

### Requirement: Empty and Error States
The page SHALL show a loading state while fetching, a distinct empty state when no title is ranked yet (explaining that scores are computed during processing), a distinct empty state when no suggestion exists for the selected type, and a recoverable error message with a retry action when the API fails.

#### Scenario: Scores not computed yet
- **WHEN** the API returns no entry and reports 0 scored titles out of a non-zero eligible count
- **THEN** the page SHALL explain that scores are computed during processing and are not available yet

#### Scenario: API error
- **WHEN** the suggestions request fails
- **THEN** the page SHALL show an error message and a retry control, and SHALL NOT remain in a loading state

### Requirement: Mobile Layout
Below the mobile breakpoint the list view SHALL render as vertically stacked rows and the album view as a grid of posters, without horizontal scrolling, with tappable areas of at least 44px in height, and the existing compact pagination. The two section tabs SHALL share the width of the page. The details sidepanel SHALL behave as defined for the other views.

#### Scenario: Cards on a phone
- **WHEN** the viewport is narrower than the mobile breakpoint
- **THEN** each suggestion of the list view SHALL be a stacked row showing its title, type and score with no horizontal scroll

### Requirement: Mobile Header Actions
Below the mobile breakpoint the view switch, the dismissed titles control (with its count) and the refresh control SHALL sit on the line of the page title, as icon buttons with an accessible name and a tappable area of at least 44px. The view switch SHALL be a single button that shows the view it leads to.

#### Scenario: Switching view on a phone
- **WHEN** the list is shown on a phone
- **THEN** a single button named "Show as album" SHALL switch to the album view and then be named "Show as list"

### Requirement: Translated Interface
All text of the page SHALL be available in English and French and follow the active UI language, including the empty states, the coverage hint, the library notice and the media type labels.

#### Scenario: Switching language
- **WHEN** the user switches the UI language to French
- **THEN** the page text SHALL be displayed in French without reloading

#### Scenario: Locale parity
- **WHEN** the test suite compares the English and French catalogs of the page
- **THEN** both SHALL contain exactly the same keys
