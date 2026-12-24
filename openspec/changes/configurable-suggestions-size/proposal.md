# Proposal

## Why

The number of titles ranked on the Suggestions page (`suggestions.max_results`, default 100) can only be changed through `config.yml` or an environment variable, followed by a restart. A user who wants a shorter or a longer ranking should be able to set it from the dashboard's settings.

## What Changes

- `suggestions.max_results` becomes an overridable applicative setting: it can be set and reset from the interface, reports its origin ("Interface" or "Config"), and applies without a restart. This reverses the earlier choice to keep it file/env only.
- A value below 1, or one that is not a whole number, is rejected with a client error and nothing is stored.
- The Configuration page shows the setting in a "Suggestions" card of the "Avancé" tab.
- Documentation states that the setting can be overridden from the interface, and that an override wins over the file or environment value.

Out of scope: the page size (20), the size of the "Recently processed" tab (12) and `suggestions.discovery_window`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-settings`: adds the suggestions ranking size to the overridable fields, with its value bounds.
- `media-suggestions-api`: the bounded ranking uses the effective maximum, stored override included, read on each request.
- `frontend-app-settings-management`: adds the "Suggestions" card holding the setting.

## Impact

- Backend: `internal/settings` (field registry, value validation), `internal/api` (suggestions endpoint, settings error response).
- Frontend: settings field groups, the "Avancé" tab section, English and French locales.
- API: `GET /api/v1/settings` lists one more field; `PUT /api/v1/settings/suggestions.max_results` becomes valid. A value of the wrong type sent to any setting is answered with `400` instead of `500`.
- Data: no migration; the override uses the existing overrides table.
- Documentation: `README.md`, `docs/RATINGS.md`.
