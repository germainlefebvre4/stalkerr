# Spec Delta

## ADDED Requirements

### Requirement: Dismiss Action
Each suggestion card SHALL offer a "Not interested" action, and so SHALL the item details sidepanel when it is opened from a suggestion. The action SHALL dismiss the title through the suggestions API without a confirmation dialog, and SHALL be operable by keyboard and by touch. Dismissing SHALL NOT open the details, SHALL NOT start a download and SHALL NOT be offered on items opened from other tabs.

#### Scenario: Dismissing from a card
- **WHEN** the user activates "Not interested" on a card
- **THEN** the title SHALL be dismissed, SHALL disappear from the zone and from the list, and the list SHALL be refilled with the next ranked title so it keeps its size

#### Scenario: Dismissing does not open the details
- **WHEN** the user activates "Not interested" on a card
- **THEN** the item details sidepanel SHALL NOT open

#### Scenario: Dismissing from the sidepanel
- **WHEN** the user dismisses the title from the sidepanel opened from a suggestion
- **THEN** the sidepanel SHALL close and the title SHALL disappear from the page

#### Scenario: Staying on the same page
- **WHEN** the user dismisses a title while on page 3 of the list
- **THEN** the page SHALL remain on page 3, or on the last page when it no longer exists

#### Scenario: Dismissal fails
- **WHEN** the dismissal request fails
- **THEN** the title SHALL stay in the list and an error message SHALL tell the user the title could not be dismissed

#### Scenario: No action on other tabs
- **WHEN** an item is opened from the Downloads or the Playlist tab
- **THEN** its sidepanel SHALL NOT offer "Not interested"

### Requirement: Dismissed Titles View
The page SHALL offer a way to open the list of dismissed titles, showing for each its title and year when known, its media type and the date of the dismissal, most recent first and paginated. Each entry SHALL show the title's TMDB poster when it has one, and otherwise a slab in the title's ink. Each entry SHALL have a "Restore" action that removes the dismissal and takes the entry out of the view. The control that opens the view SHALL show the number of dismissed titles, and SHALL remain reachable when the suggestions list is empty.

#### Scenario: Opening the view
- **WHEN** the user opens the dismissed titles view
- **THEN** it SHALL list the dismissed titles with their type and dismissal date, latest first

#### Scenario: Restoring a title
- **WHEN** the user restores a title from the view
- **THEN** it SHALL leave the view and, when the user returns to the suggestions, the title SHALL be listed again if it is within the ranked set

#### Scenario: Title that is no longer known
- **WHEN** a dismissed title has no stored title
- **THEN** its entry SHALL show its media type and TMDB id and still offer "Restore"

#### Scenario: Nothing dismissed
- **WHEN** no title is dismissed
- **THEN** the view SHALL say so instead of showing an empty list

#### Scenario: Count on the control
- **WHEN** 7 titles are dismissed
- **THEN** the control that opens the view SHALL show 7

### Requirement: Ordering Mode Switch
The page SHALL let the user choose between two modes for the ranked list, "Best" and "Discoveries", defaulting to "Best", and SHALL remember the choice across sessions. Changing the mode SHALL reload the ranked list and return it to its first page. The mode SHALL NOT change the "Recently processed" zone, which remains ranked best first for the selected media type. In "Discoveries", the page SHALL say that the selection rotates weekly.

#### Scenario: Default mode
- **WHEN** the user opens the Suggestions page for the first time
- **THEN** the "Best" mode SHALL be selected and the list SHALL be ranked best first

#### Scenario: Switching to Discoveries
- **WHEN** the user selects "Discoveries"
- **THEN** the list SHALL show the weekly selection from the API in the order it returns, on page 1, and the zone SHALL be unchanged

#### Scenario: Choice is remembered
- **WHEN** the user selected "Discoveries" and reloads the dashboard
- **THEN** the Suggestions page SHALL open in "Discoveries"

#### Scenario: Rotation notice
- **WHEN** the "Discoveries" mode is selected
- **THEN** the page SHALL state that the selection changes every week

### Requirement: Genre and Decade Filters
The page SHALL let the user restrict the ranked list to a genre and to a decade, using the facet values returned by the API for the selected media type, each with its number of titles under the other filter. A value with no title SHALL NOT be selectable, and a selected value SHALL always be removable. Neither filter SHALL be applied by default. Changing a filter SHALL reload the ranked list and return it to its first page. Changing the media type SHALL keep the selected values that the new type also offers and SHALL clear the others. The filters SHALL NOT change the "Recently processed" zone. A control SHALL clear the active filters.

#### Scenario: Filtering by genre
- **WHEN** the user selects the genre Thriller
- **THEN** the list SHALL show only Thrillers, on page 1, and the selector SHALL still offer every genre of the selected type

#### Scenario: Genre and decade together
- **WHEN** the user selects a genre and a decade
- **THEN** the list SHALL show only titles matching both

#### Scenario: Changing the media type
- **WHEN** the user has Drama and Horror selected and switches from movies to TV shows, which have no Horror
- **THEN** Drama SHALL stay selected, Horror SHALL be cleared and the list SHALL be reloaded

#### Scenario: Value without a title
- **WHEN** the user has the 1980s selected and no Western dates from them
- **THEN** Western SHALL be offered with a count of 0 and SHALL NOT be selectable

#### Scenario: Clearing filters
- **WHEN** the user clears the filters
- **THEN** the list SHALL return to the unfiltered list, on page 1

#### Scenario: Filter leaves nothing
- **WHEN** the active filters leave no title
- **THEN** the page SHALL show an empty state that names the filters and offers to clear them, distinct from the "no suggestion" state

## MODIFIED Requirements

### Requirement: Ranked List
In its own tab the page SHALL show the ranked suggestions for the selected media type, paginated using the existing pagination control, with the page changing on demand and no automatic reordering. In the "Best" mode the list SHALL be ordered best first. In the "Discoveries" mode it SHALL be shown in the order returned by the API. A title SHALL appear in both the zone and the list when it qualifies for both.

#### Scenario: Browsing pages
- **WHEN** the user goes to page 2
- **THEN** the list SHALL show the next ranked titles, keeping the zone and the selector unchanged

#### Scenario: Browsing pages in Discoveries
- **WHEN** the user goes to page 2 in the "Discoveries" mode
- **THEN** the list SHALL continue the same weekly selection with no title repeated from page 1
