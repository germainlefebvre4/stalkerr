# Tasks

## 1. Dismissal storage and endpoints

- [x] 1.1 Add the `SuggestionDismissal` model (`media_type`, `tmdb_id` unique together, `dismissed_at`) in `internal/models`, register it in `runMigrations`, and verify with a database test that a fresh migration creates the table and that a second migration is a no-op
- [x] 1.2 Add `POST /api/v1/suggestions/dismissals` with validation (`media_type` in `movie`/`tv`, `tmdb_id` > 0) and an insert that does nothing on conflict; verify with API tests for `201` on first call, `200` and unchanged `dismissed_at` on repeat, and `400` on an invalid type or id
- [x] 1.3 Add `GET /api/v1/suggestions/dismissals` (newest first, `limit`/`offset` envelope, title and year resolved through a left join on `movies` and `tvshows`); verify with tests for ordering, a resolved title, a title no longer stored, and the empty case
- [x] 1.4 Add `DELETE /api/v1/suggestions/dismissals/:media_type/:tmdb_id` (`204`, idempotent, `400` on an invalid type); verify with tests for removal, a title that is not dismissed, and the invalid type
- [x] 1.5 Verify with a test that dismissing and restoring change no `processed_lines`, `movies` or `tvshows` row and send no request to TMDB, MDBList, Radarr or Sonarr (use the existing fake servers from `suggestions_library_test.go`)

## 2. Facet data on candidates

- [x] 2.1 Add `Genres *string` and `Year int` to `ratings.Candidate` and a join, around `withRatingsSQL`, that takes them from the representative line's `movies` or `tvshows` row; keep `withRatingsSQL` and `BackfillSelection` unchanged and verify the existing `internal/ratings` tests still pass
- [x] 2.2 Add `ratings` tests on SQLite for the join: a movie, a series with several episode rows, a title with no genre and a title with year 0
- [x] 2.3 Add genre helpers in `internal/api` (split on `", "`, trim, case-insensitive whole-name match, decade of a year) and verify with table-driven unit tests, including `Fiction` against `Science Fiction`, `Action & Adventure`, an empty value and a year of 0

## 3. Suggestions pipeline

- [x] 3.1 Parse and validate `mode`, `genre` and `decade` in `parseSuggestionFilters` (`invalid_mode`, `invalid_decade`); verify with API tests for the default, a valid value, an invalid mode, a decade that is not a multiple of 10 and an empty `genre`
- [x] 3.2 Apply the genre and decade filters in the pipeline after ranking and before the exclusions; verify with tests that `total`, the cap and the weighted ratings behave as in the Facets Apply Before the Cap requirement, and that the coverage is unchanged
- [x] 3.3 Load the dismissals once per request and exclude them after the library exclusion and before the cap; verify with tests for a dismissed best-ranked title, the refill from the title ranked beyond the cap, `total` with fewer titles than the maximum, the `recent=true` zone, and unchanged weighted ratings and coverage
- [x] 3.4 Add `suggestions.discovery_window` to `SuggestionsConfig` (default 300, environment binding, entry in `settings/registry.go` as file/env only) with the rules "below N is raised to N" and "invalid falls back to the default"; verify with config tests
- [x] 3.5 Implement the `discoveries` mode: window of the first K titles in `best` order, sort key `sha256(ISO week | media_type | tmdb_id)` as an unsigned 64-bit integer with ties on the `best` order, first N kept, clock from `suggestionsNow`; verify with tests for the 300-in-100 selection, a window larger than the ranked set, a window below the maximum, and identical weighted ratings in both modes
- [x] 3.6 Verify the rotation properties with tests: same list and same order for two requests in one week, no repeated or skipped title across pages, a different order the next week (set `suggestionsNow`), dismissing a listed title keeps the relative order of the others, and `mode=discoveries&recent=true` selects among recent titles only
- [x] 3.7 Add `facets` to the response: genres and decades with counts, computed after the type filter and the two exclusions and before the genre, decade, `recent` and mode filters; add the DTO fields in `dto.go` and verify with tests for the requested type, a selected facet not hiding the others, a dismissed last title of a genre disappearing from the list, and empty lists when nothing is ranked
- [x] 3.8 Verify that a request in every mode and with every facet writes nothing and sends no request to TMDB or MDBList, extending the existing read-only tests, and that a default request returns the same entries and order as before this change
- [ ] 3.9 Measure the endpoint on a seeded catalogue of about 16,000 titles (default request against the new pipeline in `best`, `discoveries` and with a facet) and record the figures in the pull request; investigate only if the latency is clearly worse than the baseline
- [x] 3.10 Update `docs/RATINGS.md` and the suggestions section of `README.md` with the three endpoints, the new query parameters, the facets field and `suggestions.discovery_window`; verify the documented `curl` examples run against a local instance

## 4. Frontend data layer

- [x] 4.1 Add the types (`SuggestionMode`, facet values, dismissed entry) to `frontend/src/types.ts` and extend `api.getSuggestions` with `mode`, `genre` and `decade`, plus `dismissSuggestion`, `getDismissedSuggestions` and `restoreSuggestion` in `services/api.ts`; verify with `api.test.ts` cases for the query strings, the methods and the error paths
- [x] 4.2 Extend `useSuggestions` with `mode` (remembered in `localStorage` under `stalkeer_suggestions_mode`), `genre` and `decade`, with page 1 on any change, both filters cleared on a type change, and a zone request that still sends only the type; verify with `useSuggestions.test.ts` cases for each rule
- [x] 4.3 Add the dismiss flow to the hook: call the API, reload the list and the dismissed count, keep the previous data visible during the reload, clamp the page when it no longer exists, and keep the title with an error state when the call fails; verify with hook tests for success, a page that disappears and a failure
- [x] 4.4 Add a `useDismissedSuggestions` hook (list, pagination, restore, count); verify with its own test file for loading, restoring a title and the empty case

## 5. Frontend interface

- [x] 5.1 Restructure `SuggestionCard` so the activatable area and a new "Not interested" button are siblings in a container, with the button reachable by keyboard and by touch and at least 44px high on mobile; verify with `SuggestionCard.test.tsx` that the button dismisses without opening the details and that Enter and Space on the card still open them
- [x] 5.2 Add an optional dismiss action to `MediaOccurrenceDrawer`, passed only by `SuggestionsTab`; verify with tests that the action closes the drawer and dismisses the title, and that the drawer opened from the other tabs shows no such action
- [x] 5.3 Add the "Best" / "Discoveries" switch and the weekly rotation notice to `SuggestionsTab`, following the media type selector pattern; verify with `SuggestionsTab.test.tsx` for the default, the choice remembered after a reload, and the zone staying unchanged
- [x] 5.4 Add the genre and decade selectors fed by `facets` (each value with its count) and a clear-filters control, with the dedicated empty state when the filters leave nothing; verify with tests for a single filter, both together, a type change clearing them, and the empty state offering to clear
- [x] 5.5 Add the dismissed titles view (control with the count, reachable when the list is empty, entries with type, year and date, "Restore", empty message); verify with tests for opening, restoring, an entry with no stored title and zero dismissed
- [x] 5.6 Add every new text to `locales/en/suggestions.json` and `locales/fr/suggestions.json`; verify that `suggestionsLocaleParity.test.ts` passes and that the page has no untranslated key in either language
- [x] 5.7 Check the new controls on a 390px viewport (no horizontal scroll, 44px targets) and on desktop with the dev server and the browser, and note the result in the pull request

## 6. Integration check

- [x] 6.1 Run the Go test suite and the frontend test, type-check and lint commands of the repository and verify they pass
- [x] 6.2 Run `openspec validate renew-best-rated --strict` and verify it passes
- [x] 6.3 Against a local instance with seeded data, verify end to end: dismiss the first title and see the 101st enter, restore it and see it return at its rank, switch to "Discoveries" and see the same list on reload, select a genre and see a top 100 that differs from the global one

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied, so the three delta specs are merged into the main specs.
- Verify the archived result: `suggestion-dismissals` is a new main spec and the two modified specs carry the new requirements.
