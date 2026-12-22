# frontend-suggestions-page Specification

## Purpose

Gives the dashboard a Suggestions page that highlights well-rated movies and TV shows among the processed playlist items, with the most recently processed ones featured first, and lets the user open any suggestion in the existing item details to download it.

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
The page SHALL let the user choose to list movies, TV shows or both, defaulting to both, and SHALL remember the choice across sessions. Changing it SHALL reload the highlight zone and the ranked list for that selection and return the list to its first page.

#### Scenario: Switching to series
- **WHEN** the user selects TV shows
- **THEN** the highlight zone and the ranked list SHALL show only TV shows and the list SHALL be on page 1

#### Scenario: Choice is remembered
- **WHEN** the user selected movies and reloads the dashboard
- **THEN** the Suggestions page SHALL open with movies selected

### Requirement: Recently Processed Zone
Above the ranked list the page SHALL show a "Recently processed" zone containing the best-ranked titles processed in the last 7 days for the selected media type, as returned by the suggestions API with `recent=true`. The zone SHALL be hidden when it has no title.

#### Scenario: Zone shows recent titles
- **WHEN** recent eligible titles exist for the selected type
- **THEN** the zone SHALL list the best-ranked ones first, above the main list

#### Scenario: No recent title
- **WHEN** no eligible title was processed in the last 7 days
- **THEN** the zone SHALL NOT be rendered and the ranked list SHALL be the first content of the page

### Requirement: Ranked List
Below the highlight zone the page SHALL show the ranked suggestions for the selected media type, best first, paginated using the existing pagination control, with the page changing on demand and no automatic reordering. A title SHALL appear in both the zone and the list when it qualifies for both.

#### Scenario: Browsing pages
- **WHEN** the user goes to page 2
- **THEN** the list SHALL show the next ranked titles, keeping the zone and the selector unchanged

### Requirement: Bounded List
The ranked list SHALL contain at most the number of titles the API reports in `total`, which is bounded by the API's maximum size (100 by default), and the pagination control SHALL page only within that bounded total.

#### Scenario: Bounded list
- **WHEN** the API reports a `total` of 100 for a catalogue of 16,000 eligible titles
- **THEN** the pagination SHALL offer 5 pages of 20 and no further page

### Requirement: Suggestion Card Content
Each suggestion SHALL show its TMDB title and year, whether it is a movie or a TV show, its genres when known, and its TMDB score as a percentage with the number of votes. A card SHALL show the title's TMDB poster when it has one; without a poster, or if it fails to load, it SHALL show a slab in the title's ink. A card in a ranked list SHALL keep its rank visible over the poster.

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
When the API reports `unavailable` for a service relevant to the selected media type (Radarr for movies, Sonarr for TV shows, both for all), the page SHALL show a notice above the highlight zone naming the affected service and stating that titles already in that library may appear in the list. The notice SHALL NOT be shown for a service that is `applied` or `not_configured`, nor for one that is unrelated to the selected media type.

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
Below the mobile breakpoint the zone and the list SHALL render as vertically stacked cards without horizontal scrolling, with tappable areas of at least 44px in height, and the existing compact pagination. The details sidepanel SHALL behave as defined for the other views.

#### Scenario: Cards on a phone
- **WHEN** the viewport is narrower than the mobile breakpoint
- **THEN** each suggestion SHALL be a stacked card showing its title, type and score with no horizontal scroll

### Requirement: Translated Interface
All text of the page SHALL be available in English and French and follow the active UI language, including the empty states, the coverage hint, the library notice and the media type labels.

#### Scenario: Switching language
- **WHEN** the user switches the UI language to French
- **THEN** the page text SHALL be displayed in French without reloading

#### Scenario: Locale parity
- **WHEN** the test suite compares the English and French catalogs of the page
- **THEN** both SHALL contain exactly the same keys
