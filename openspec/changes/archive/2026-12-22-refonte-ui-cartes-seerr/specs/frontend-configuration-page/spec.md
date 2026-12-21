# Spec Delta

## ADDED Requirements

### Requirement: Theme Selector
The "Apparence" section SHALL provide a theme selector with "Sombre", "Clair" and "Système". The choice SHALL apply immediately, persist across sessions and be applied before the first paint. "Système" SHALL follow the operating system's color scheme live. Absent a stored preference, the dark theme SHALL be used.

#### Scenario: Selecting Clair re-renders immediately
- **WHEN** the user selects "Clair" in the Apparence section
- **THEN** the frontend SHALL immediately apply the light theme's tokens and persist the choice

#### Scenario: Selecting Sombre re-renders immediately
- **WHEN** the user selects "Sombre" while the light theme is active
- **THEN** the frontend SHALL immediately apply the dark theme's tokens and persist the choice

#### Scenario: Stored preference is restored on next visit
- **WHEN** a user who previously selected "Clair" reopens the dashboard in a new browser session
- **THEN** the frontend SHALL render in the light theme without requiring the user to switch again

#### Scenario: No stored preference defaults to dark
- **WHEN** a user opens the dashboard for the first time, with no theme preference stored
- **THEN** the frontend SHALL render in the dark theme

#### Scenario: Système follows the operating system
- **WHEN** the user selects "Système" while the operating system is set to light, and the operating system later switches to dark
- **THEN** the frontend SHALL render light first, then switch to dark without a reload

#### Scenario: No flash on load
- **WHEN** a user whose stored theme is "Clair" reloads the dashboard
- **THEN** the first painted frame SHALL already use the light theme

#### Scenario: Previously stored preferences are kept
- **WHEN** a user who stored "light" or "dark" before the upgrade opens the dashboard
- **THEN** the frontend SHALL apply that same theme

### Requirement: Default Playlist Preferences
The "Préférences" section SHALL let the user set the default Playlist page size (10, 50 or 100), the default Affichage (Liste or Album) and the default Titres (En vrac or Par série), using the persisted preferences the Playlist tab already reads and writes. A change SHALL apply at once if the Playlist tab is mounted, and otherwise on its next opening.

#### Scenario: Changing page size applies live when Playlist is open
- **WHEN** the Playlist tab is active and the user changes the default page size to `50`
- **THEN** the Playlist tab's displayed page size SHALL update to `50`

#### Scenario: Changing default Titres without visiting Playlist
- **WHEN** the Playlist tab is not mounted and the user sets the default Titres to "Par série"
- **THEN** the frontend SHALL persist "grouped" as the default Titres, and the Playlist tab SHALL open grouped by series the next time it is activated

#### Scenario: Changing default Affichage
- **WHEN** the user sets the default Affichage to "Album"
- **THEN** the frontend SHALL persist it, and the Playlist tab SHALL open as an album the next time it is activated

## REMOVED Requirements

### Requirement: Theme Toggle
**Reason**: The two-state light/dark toggle defaulting to light is replaced by a three-option selector (Sombre, Clair, Système) defaulting to dark and applied before first paint.
**Migration**: See "Theme Selector" in this capability. Stored values "light" and "dark" keep their meaning.

### Requirement: Default Playlist Page Size and View Preferences
**Reason**: The single "view" preference (list or grouped) is split into two: Affichage (Liste/Album) and Titres (En vrac/Par série).
**Migration**: See "Default Playlist Preferences" in this capability. The stored "items"/"grouped" value now means En vrac/Par série.
