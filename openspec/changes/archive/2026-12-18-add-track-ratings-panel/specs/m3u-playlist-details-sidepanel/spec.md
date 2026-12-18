## ADDED Requirements

### Requirement: Ratings Badges in the Sidepanel
The sidepanel SHALL display, in its TMDB section for an item matched to a movie or TV show, a row of rating badges: the Rotten Tomatoes Tomatometer, the Rotten Tomatoes Popcornmeter and the TMDB user score. Each badge SHALL show its pictogram and its integer percentage, and SHALL be omitted when that score is unavailable. The row SHALL be shown in both the Playlist tab and the Radarr/Sonarr tab, since both open the same sidepanel.

#### Scenario: All three scores available
- **WHEN** the user opens the sidepanel for an item whose ratings include the Tomatometer, the Popcornmeter and the TMDB score
- **THEN** the panel SHALL display three badges, each with its pictogram and percentage

#### Scenario: Only the TMDB score available
- **WHEN** no MDBList key is configured, or MDBList has no Rotten Tomatoes data for the title
- **THEN** the panel SHALL display the TMDB badge alone, with no placeholder, error or empty space for the missing badges

#### Scenario: No score available
- **WHEN** none of the three scores is available for the item
- **THEN** the panel SHALL render no ratings row and no error message

#### Scenario: Unmatched item
- **WHEN** the user opens the sidepanel for an item with no associated movie or TV show
- **THEN** the panel SHALL NOT request or display ratings

### Requirement: Rating Pictograms Reflect the Score
The Tomatometer pictogram SHALL be a fresh tomato when the score is 60% or above and a splat (rotten) otherwise. The Popcornmeter pictogram SHALL be a full popcorn bucket when the score is 60% or above and a spilled bucket otherwise. The TMDB badge SHALL use the TMDB logo. Each badge SHALL carry an accessible text label naming the source and the score.

#### Scenario: Fresh critics score
- **WHEN** the Tomatometer is 84%
- **THEN** the badge SHALL show the fresh tomato pictogram

#### Scenario: Rotten critics score
- **WHEN** the Tomatometer is 45%
- **THEN** the badge SHALL show the rotten pictogram

#### Scenario: Spilled audience score
- **WHEN** the Popcornmeter is 38%
- **THEN** the badge SHALL show the spilled popcorn pictogram

#### Scenario: Accessible naming
- **WHEN** a screen reader reaches a rating badge
- **THEN** it SHALL announce the source name and the percentage, not only the pictogram

### Requirement: Rating Badge Details and Links
Each rating badge SHALL expose its vote count in a tooltip when known. The Rotten Tomatoes badges SHALL link to the title's Rotten Tomatoes page, opening in a new tab, only when the link is known. The TMDB badge SHALL NOT duplicate the link to the title's TMDB page that the panel already offers as its TMDB button: it SHALL be plain content that only reveals its vote-count tooltip. The panel SHALL display "Data via MDBList", linking to mdblist.com, whenever a Rotten Tomatoes badge is shown.

#### Scenario: Vote count tooltip
- **WHEN** the user hovers or focuses a badge whose vote count is known
- **THEN** a tooltip SHALL show the number of votes or reviews behind the score

#### Scenario: Link to the Rotten Tomatoes page
- **WHEN** the user activates a Rotten Tomatoes badge and a page link is known
- **THEN** the Rotten Tomatoes page of the title SHALL open in a new tab with no opener access

#### Scenario: TMDB badge is not a second TMDB link
- **WHEN** the TMDB badge is displayed in the sidepanel
- **THEN** it SHALL NOT be a link, and the panel's TMDB button SHALL remain the single link to the title's TMDB page

#### Scenario: Badge without a known link
- **WHEN** a badge has no known link
- **THEN** it SHALL render as non-interactive content

#### Scenario: Attribution shown with MDBList data
- **WHEN** at least one Rotten Tomatoes badge is displayed
- **THEN** the panel SHALL display "Data via MDBList" with a link to mdblist.com

#### Scenario: No attribution without MDBList data
- **WHEN** only the TMDB badge is displayed
- **THEN** the panel SHALL NOT display the MDBList attribution

### Requirement: Ratings Loading Does Not Block the Sidepanel
The sidepanel SHALL render immediately with its existing content and SHALL load ratings asynchronously. While ratings load, the ratings row SHALL reserve its space so the layout does not shift when badges appear. A failed or slow ratings request SHALL NOT delay, block or break any other part of the sidepanel or any of its actions.

#### Scenario: Slow ratings request
- **WHEN** the sidepanel is opened and the ratings request is still in flight
- **THEN** the sidepanel content and its action bar SHALL be fully usable, with the ratings row showing a loading placeholder

#### Scenario: Failed ratings request
- **WHEN** the ratings request fails
- **THEN** the sidepanel SHALL remove the placeholder without showing an error and remain fully usable

#### Scenario: Selection changes while loading
- **WHEN** the user selects another item before the previous item's ratings have loaded
- **THEN** the panel SHALL display only the newly selected item's ratings and SHALL discard the earlier response

### Requirement: Ratings Row Localization
All labels, tooltips and accessible names of the ratings row SHALL be available in English and French, following the application's active language.

#### Scenario: French interface
- **WHEN** the interface language is French and ratings are displayed
- **THEN** the badge labels, tooltips and attribution wording SHALL appear in French
