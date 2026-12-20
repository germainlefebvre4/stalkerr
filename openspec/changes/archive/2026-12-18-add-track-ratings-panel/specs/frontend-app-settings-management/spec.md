## ADDED Requirements

### Requirement: MDBList Settings Card
The integrations tab of the Configuration page SHALL include an MDBList card exposing the `mdblist.api_key` field, following the same field behaviors as the other integration cards: origin indicator, edit and clear, and masked display of the secret. The card SHALL explain that the key enables the Rotten Tomatoes scores in the track details panel, and that it is optional. The field SHALL NOT show a restart-required indicator.

#### Scenario: Card is displayed
- **WHEN** the user opens the integrations tab of the Configuration page
- **THEN** an MDBList card with the API key field SHALL be displayed alongside the Radarr, Sonarr, TMDB and Jellyfin cards

#### Scenario: Setting the key
- **WHEN** the user enters a key in the MDBList card and saves it
- **THEN** the field SHALL show origin "interface", display the value masked, and no restart-required indicator

#### Scenario: Clearing the key
- **WHEN** the user clears the stored override of the MDBList key
- **THEN** the field SHALL revert to its file/environment value, or to empty, with origin "config"

#### Scenario: No connection test
- **WHEN** the MDBList card is displayed
- **THEN** it SHALL NOT offer a "Test connection" action
