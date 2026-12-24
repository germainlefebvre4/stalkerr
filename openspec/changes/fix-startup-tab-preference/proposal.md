## Why

The "Startup tab" preference shares its stored value with the last visited tab, so normal navigation overwrites the user's choice. Choosing "Downloads" and then opening Playlist makes the app reopen on Playlist.

## What Changes

- The startup tab preference gets its own stored value, never written by navigation.
- A new "Last visited tab" option, selected by default, keeps the current behaviour for users who have not chosen a tab.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `frontend-configuration-page`: the Default Startup Tab Preference is persisted apart from the last visited tab and offers "Last visited tab".

## Impact

Frontend only: `App.tsx`, the `settings` locale files (en, fr) and `App.test.tsx`. No API change. A tab previously picked in Préférences was stored as the last visited tab, so existing users start on "Last visited tab".
