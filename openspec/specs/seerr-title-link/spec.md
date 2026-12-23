# seerr-title-link Specification

## Purpose

Leads from a title shown in the dashboard to the page of the same title in Seerr, so that the user does not have to search for it again there.

## Requirements

### Requirement: Open in Seerr Action
When a Seerr address is configured, every detail panel that presents a movie or TV show with a known TMDB id SHALL offer an "Open in Seerr" action in the title header. It SHALL lead to `<address>/movie/<tmdb id>` for a movie and to `<address>/tv/<tmdb id>` for a TV show.

#### Scenario: Movie
- **WHEN** the Seerr address is `https://seerr.example.com` and the user opens the panel of a movie whose TMDB id is 603
- **THEN** the header SHALL offer an action leading to `https://seerr.example.com/movie/603`

#### Scenario: TV show or episode
- **WHEN** the user opens the panel of a TV show, or of one of its episodes, whose show has TMDB id 1399
- **THEN** the action SHALL lead to `<address>/tv/1399`

#### Scenario: Every panel that presents a title
- **WHEN** the user opens the Playlist title panel, track details, the details of a suggestion, a Radarr movie, a Sonarr series, a download or an error, for a title with a known TMDB id
- **THEN** each SHALL offer the action

#### Scenario: Title the playlist does not hold
- **WHEN** a Radarr or Sonarr title has no playlist match but is presented with its TMDB id
- **THEN** the action SHALL be offered for it

#### Scenario: Address with a trailing slash or a path
- **WHEN** the configured address is `https://home.example.com/seerr/`
- **THEN** a movie with TMDB id 603 SHALL lead to `https://home.example.com/seerr/movie/603`

### Requirement: No Action When the Link Cannot Be Built
The system SHALL NOT show the action when the Seerr address is empty or is not an absolute `http` or `https` URL, when the title has no TMDB id, or when the address cannot be read. In all these cases the panel SHALL otherwise behave as it does without Seerr, with no error message.

#### Scenario: No address configured
- **WHEN** no Seerr address is configured
- **THEN** no panel SHALL show the action

#### Scenario: Address without a web scheme
- **WHEN** the configured address is `seerr.example.com` or starts with `javascript:`
- **THEN** no panel SHALL show the action

#### Scenario: Unmatched title
- **WHEN** the user opens the panel of a title with no TMDB association
- **THEN** the panel SHALL NOT show the action

#### Scenario: Settings cannot be read
- **WHEN** the request for the Seerr address fails
- **THEN** the panel SHALL display the title as usual, without the action and without an error

### Requirement: Seerr Opens Outside the Dashboard
The action SHALL be a standard web link that opens Seerr outside the current dashboard view, leaving the dashboard and the open panel as they were, and SHALL NOT send the dashboard's address to Seerr as a referrer. Following it SHALL NOT make the system call Seerr or change any data.

#### Scenario: Returning to the dashboard
- **WHEN** the user follows the action and then comes back to the dashboard
- **THEN** the same panel SHALL still be open on the same title

#### Scenario: No side effect
- **WHEN** the user follows the action
- **THEN** the system SHALL NOT create any request in Seerr, Radarr or Sonarr

### Requirement: Action Readability and Access
The action SHALL be shown as the Seerr logo, SHALL carry a localized accessible name and tooltip naming Seerr (French and English), SHALL stay recognisable over any poster backdrop and in both themes, SHALL be reachable by keyboard, and SHALL offer a touch target of at least 2.75rem in height on touch screens.

#### Scenario: French interface
- **WHEN** the dashboard language is French
- **THEN** the action SHALL be named "Ouvrir dans Seerr"

#### Scenario: Phone
- **WHEN** the panel is shown on a narrow touch screen
- **THEN** the action SHALL be fully visible within the header and at least 2.75rem high

### Requirement: Seerr Settings Card
The Integrations tab of the Configuration page SHALL include a Seerr card with the Seerr address, following the field behaviors of the other integration cards (origin, edit, clear) and offering no connection test. The card SHALL explain that the address is the one the user's browser uses, including `http://` or `https://`.

#### Scenario: Card is displayed
- **WHEN** the user opens the Integrations tab
- **THEN** a Seerr card with the address field SHALL be displayed with the other integration cards

#### Scenario: Saving an address applies it
- **WHEN** the user saves an address in the Seerr card and then opens a title panel without reloading the dashboard
- **THEN** the panel SHALL offer the action with the saved address

#### Scenario: Clearing the address
- **WHEN** the user clears the stored address and no file or environment value exists
- **THEN** panels opened afterwards SHALL NOT show the action
