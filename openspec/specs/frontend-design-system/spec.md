# frontend-design-system Specification

## Purpose

Defines the visual language of the dashboard: design tokens for the dark and light themes (a Seerr-like indigo-on-cool-grey palette), bundled typography, title cards, status badges and iconography, so that every screen shares one coherent, self-contained look.

## Requirements

### Requirement: Design Tokens Shared By Both Themes
The frontend SHALL define colors, surfaces, borders, radii and typography as design tokens, with the same token names resolving to one value set per theme. The dark theme SHALL use cool dark-grey surfaces on three levels with a single indigo accent; the light theme SHALL use cool light-grey and white surfaces with the same accent role.

#### Scenario: Dark theme palette
- **WHEN** the dark theme is active
- **THEN** the page background, the surface and raised-surface levels, the border, the primary and muted text levels and the accent SHALL resolve to the dark token values, with one indigo accent color

#### Scenario: Light theme keeps the same roles
- **WHEN** the light theme is active
- **THEN** the same token names SHALL resolve to the light values, so that no component needs theme-specific markup

#### Scenario: Components consume tokens
- **WHEN** a component needs a color, radius or font
- **THEN** it SHALL obtain it from a design token, and no component SHALL hard-code a color literal that bypasses the active theme

### Requirement: Contrast and Focus Visibility
Text, badge and status colors SHALL meet a contrast ratio of at least 4.5:1 against their own background in both themes, and every interactive element SHALL show a visible focus ring, distinct from the accent fill, when focused by keyboard.

#### Scenario: Status text is legible in both themes
- **WHEN** success, error or pending text is rendered on a surface in either theme
- **THEN** its contrast ratio against that surface SHALL be at least 4.5:1

#### Scenario: Badge label is legible on its fill
- **WHEN** a status badge is rendered in either theme
- **THEN** the badge label color SHALL have a contrast ratio of at least 4.5:1 against the badge fill

#### Scenario: Keyboard focus is visible
- **WHEN** a user tabs to a button, link, card or input
- **THEN** a visible focus ring SHALL be displayed around it in both themes

### Requirement: Title Cards
A title card SHALL represent a processed title with its TMDB poster when the title has one. It SHALL show the title, a status badge at its top left when it has a state to report, and a bottom meta line (year or episode label, resolution). Its background ink SHALL be chosen from a fixed set of six inks by the title, so every card of the same title shares one ink in both themes, and its text SHALL be white on that ink. The poster SHALL cover the ink; the title and meta line SHALL stay readable over it on a solid backing. A card whose title has no poster, or whose poster fails to load, SHALL show the ink alone. Posters SHALL be loaded lazily from the TMDB image host, without a referrer.

#### Scenario: Card content
- **WHEN** a downloaded movie in 1080p is rendered as a card
- **THEN** the card SHALL show its title, its status badge and a meta line containing its year and "1080p", and no processing time

#### Scenario: Same title, same ink
- **WHEN** two episodes of the same series are rendered as cards
- **THEN** both cards SHALL use the same ink, in the dark and in the light theme

#### Scenario: Card with a poster
- **WHEN** a movie or series with a TMDB poster is rendered as a card
- **THEN** the card SHALL show that poster behind its badge, title and meta line

#### Scenario: Card without a poster
- **WHEN** a title has no poster, or its poster fails to load
- **THEN** the card SHALL show its ink with the same content

#### Scenario: Long titles stay inside the card
- **WHEN** a card's title is longer than the card width
- **THEN** the title SHALL wrap on word boundaries and SHALL NOT overflow the card or be cut inside a word

### Requirement: Status Badges
Item states (downloaded, downloading, pending, failed) SHALL be displayed as a badge whose text label is always present, so that state is never conveyed by color alone. A downloading badge SHALL include the progress percentage. An item that was only processed SHALL carry no badge. A badge for a group of items SHALL show the most severe state it contains, ignoring processed items, with the number of items concerned; a partially downloaded group SHALL show downloaded and total counts, and a group with only processed items SHALL carry no badge.

#### Scenario: Failed state has a label
- **WHEN** an item in the failed state is rendered as a card or a row
- **THEN** a red badge with the text of that state SHALL be displayed

#### Scenario: Downloading badge shows progress
- **WHEN** an item that is 42% downloaded is rendered
- **THEN** its badge SHALL read the downloading label followed by "42 %"

#### Scenario: Group badge shows the most severe state
- **WHEN** a series with one failed episode and several downloaded episodes is rendered
- **THEN** its badge SHALL indicate one error rather than a success

#### Scenario: Partially downloaded group
- **WHEN** a series with three downloaded episodes and seven processed episodes is rendered
- **THEN** its badge SHALL read "3/10 downloaded"

#### Scenario: Processed items carry no badge
- **WHEN** a movie, or a series whose episodes are all processed, is rendered
- **THEN** no status badge SHALL be displayed

### Requirement: Bundled Typography
The frontend SHALL render UI text in a bundled sans-serif family and numeric or technical data (sizes, rates, times, episode labels, identifiers) in a bundled monospace family, both served from the application bundle with no request to a third-party font host.

#### Scenario: Fonts load without third-party access
- **WHEN** the dashboard is loaded on a host with no internet access
- **THEN** text and technical data SHALL render in the bundled fonts and no request SHALL be made to an external font service

#### Scenario: Numbers align
- **WHEN** processing times or progress values are displayed in a column or on cards
- **THEN** they SHALL use the monospace face with tabular numerals

### Requirement: Vector Iconography
The frontend SHALL use vector icons from the bundled icon library for navigation, actions and the application mark, and SHALL NOT use emoji characters as icons in navigation, headers, view controls or the favicon.

#### Scenario: Navigation uses vector icons
- **WHEN** the navigation (rail or mobile bottom bar) is rendered
- **THEN** each section SHALL be identified by a vector icon and a text label, with no emoji character

#### Scenario: Favicon is a vector image
- **WHEN** the page is loaded
- **THEN** the browser tab icon SHALL be an SVG image consistent with the application mark

### Requirement: Motion Respects User Preference
Card hover and panel transitions SHALL be disabled when the "reduce animations" setting is enabled or when the operating system requests reduced motion.

#### Scenario: Reduced motion removes card lift
- **WHEN** "reduce animations" is enabled and the pointer hovers a card
- **THEN** the card SHALL NOT move or transition

#### Scenario: Operating system preference is honored
- **WHEN** the operating system requests reduced motion
- **THEN** panel slide-in and card hover transitions SHALL NOT animate
