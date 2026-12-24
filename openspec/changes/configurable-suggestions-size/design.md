# Design

## Context

- The settings registry (`internal/settings/registry.go`) lists the overridable fields; `suggestions.max_results` is in `excludedKeys` as "file/env only".
- The suggestions endpoint reads the size from `config.Get()`, which does not include stored overrides. Registering the field alone would have no effect.
- The size is read twice in a discoveries request (the cap and `effectiveDiscoveryWindow`).
- `SetOverride` checks only the value's type, and a type error currently reaches the client as `500 database_error`.
- See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**

- The override is applied by the running server on the next request.
- A stored value can never be one that the endpoint silently ignores.

**Non-Goals:**

- Changing the ranking, the pagination or the discoveries selection.
- Caching of settings overrides.

## Decisions

### Read the effective value once per request

The handler resolves N once and passes it both to the cap and to the discoveries window, so one request cannot mix two values if the setting changes while it runs. The existing replaceable variable used by tests is kept as the single source.

The value comes from the stored overrides, as other per-request settings do (MDBList key). `settings.Effective()` loads all overrides and the M3U sources; this is a few small queries next to the ranking of the whole catalogue. Alternative: a lookup of the single key, rejected unless the existing benchmark shows a measurable cost, since it would add a second resolution path.

### Optional per-field validation in the registry

`FieldSpec` gains an optional validation function, used by `SetOverride` after decoding. Decode and validation failures are wrapped in one "invalid value" error that the API maps to `400`. Alternative: validate in the HTTP handler, rejected because `SetOverride` is where a field's rules are already enforced.

No upper bound: the file and environment values have none.

### Card in the "Avancé" tab

The tab already holds server tuning groups and already counts their overrides. Alternative: "Général" > "Préférences", next to the playlist page size. Rejected because everything there is stored in the browser, while this value is shared by all devices and has an origin badge.

## Risks / Trade-offs

- [N at or above the discoveries window (300 by default) makes "Discoveries" reorder the same titles instead of renewing them] → Accepted and documented; the window stays file/env only.
- [N below 12 also shortens the "Recently processed" tab, since the cap applies to it] → Same behaviour as with the file value today; documented.
- [A very large N makes "Discoveries" sort more titles; the response stays paginated] → No bound added.

## Migration Plan

No data migration. Rolling back leaves an unused row in the overrides table, which is ignored.
