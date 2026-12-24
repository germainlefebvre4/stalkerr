# Tasks

## 1. Overridable setting

- [x] 1.1 Add the optional per-field validation and the "invalid value" error to `internal/settings`; verify with settings tests that a refused value stores nothing and keeps the previous override.
- [x] 1.2 Register `suggestions.max_results` (whole number, at least 1, no restart) and remove it from `excludedKeys`; verify `go test ./internal/settings/...` passes, including the config field coverage test.
- [x] 1.3 Map the "invalid value" error to `400` in the settings handlers; verify with handler tests for 0, -5, 1.5, a text value, the field listing and `suggestions.discovery_window` being unknown.

## 2. Suggestions endpoint

- [x] 2.1 Resolve the effective size once per request, for the cap and the discoveries window; verify with API tests that storing then clearing an override changes `total` without a restart, in both modes.
- [x] 2.2 Check the cost of the override lookup by running the existing suggestions benchmark before and after; record both figures.
  Median of 5 runs of 20 requests, before then after: `best` 99.0 ms then 94.8 ms, `discoveries` 96.1 ms then 97.1 ms (no measurable cost, about 80 more allocations per request).
- [x] 2.3 Update `README.md` and `docs/RATINGS.md` (settable from the interface, override wins, effect on "Discoveries" and "Recently processed"); verify both mention it.

## 3. Settings card

- [x] 3.1 Add the "Suggestions" field group to the "Avancé" tab and its override count, with English and French labels; verify with component tests for save, refused value, settings search and badge count.

## 4. Integration

- [x] 4.1 Run `go test ./...` and the frontend tests, lint and build; verify they pass.
- [x] 4.2 In the running app, set the size to 50 and check the Suggestions page shows 3 pages, then reset it and check the "Config" value is back.
