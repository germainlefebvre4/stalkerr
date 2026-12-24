## MODIFIED Requirements

### Requirement: Default Startup Tab Preference
The Configuration page's "Préférences" section SHALL let the user choose what the app opens to on its next load (absent a `tab` URL parameter): "Last visited tab", the default, or one specific tab. The choice SHALL be persisted apart from the last visited tab, and tab navigation SHALL NOT change it. Setting it from "Préférences" SHALL NOT change the currently active tab in the session in which it was set.

#### Scenario: Setting the default tab does not navigate the current session
- **WHEN** the user selects "Downloads" as the startup tab in Préférences while "Home" was the active tab
- **THEN** the frontend SHALL persist "downloads" as the startup tab, and the current session SHALL NOT navigate to Downloads

#### Scenario: Default tab is used on next load
- **WHEN** the app is reloaded with no `tab` URL parameter, after the user chose "Downloads" as the startup tab and then visited Playlist
- **THEN** the frontend SHALL open directly to the Downloads tab

#### Scenario: Last visited tab
- **WHEN** the app is reloaded with no `tab` URL parameter and the startup tab is "Last visited tab"
- **THEN** the frontend SHALL open the last visited tab, or Home if none is stored

#### Scenario: URL parameter wins
- **WHEN** the app is loaded with a valid `tab` URL parameter and a specific startup tab is set
- **THEN** the frontend SHALL open the tab named by the URL
