# Tasks

## 1. TMDB client signal and configuration

- [x] 1.1 Add a typed sentinel error for the rate-limit outcome in `internal/external/tmdb` (message text unchanged, wrapped so `errors.Is` matches) and verify a client test shows `errors.Is(err, tmdb.ErrRateLimited)` after a 429 exhausts its retries, while existing TMDB tests still pass (`go test ./internal/external/tmdb/...`)
- [x] 1.2 Add `tmdb.ratings_backfill_max_titles` (default 2000) and `tmdb.ratings_backfill_budget` (default 10m) to `TMDBConfig`, with defaults and environment bindings next to the other TMDB keys, and verify a config test loads the defaults and an environment override (`go test ./internal/config/...`)
- [x] 1.3 Document the two keys in the README TMDB configuration table and `config.yml.example`, and verify the key names and defaults in the docs match the code defaults

## 2. TMDB-only batch refresh in the ratings service

- [x] 2.1 Extract the TMDB branch of `tmdbPart` into a method that fetches details, applies `UserScorePercent` and persists via `persistTMDB`, sharing the existing `singleflight` key, and have `tmdbPart` call it; verify the existing `internal/ratings` tests pass unchanged (`go test ./internal/ratings/...`)
- [x] 2.2 Expose a TMDB-only refresh entry point for a (media type, TMDB id) that never reads the MDBList key and never builds an MDBList client; verify a test with a configured MDBList key and a fake MDBList source records zero MDBList calls and leaves cached Rotten Tomatoes values and `mdblist_fetched_at` unchanged
- [x] 2.3 Add tests for the `media-ratings` delta scenarios: refresh works with no MDBList key, zero votes stores "no data" with a fetch time and no score, and a lazy `Get` within 72 hours of a refresh makes no TMDB call (`go test ./internal/ratings/...`)

## 3. Ratings backfill step in `process`

- [x] 3.1 Write the candidate selection in `internal/ratings` (eligibility as in the specs: matched, at least one `processed` line, none in `pending`/`downloading`/`organizing`/`downloaded`; left join on `media_ratings`; unscored or older than 30 days; bucket and order as in design; grouped by media type and TMDB id; limited to the cap) and verify SQLite tests cover owned titles, recent-first ordering, one row per series with many episodes, and stale-last ordering
- [x] 3.2 Write the backfill driver that walks the selection sequentially, calls the TMDB-only refresh, stops at the title cap or the time budget, continues after a failed lookup, ends the step on `tmdb.ErrRateLimited` or an open circuit, and returns counts (selected, scored, no data, failed); verify tests with a fake source for cap reached, budget reached (injectable clock), one failure continuing, rate limit ending the step, and no `no data` stored on failure
- [x] 3.3 Call the step from `internal/processor` right after `BackfillRichMetadata`, under the same `!SkipTMDB && tmdbClient != nil` gate, log one summary line, never fail the run because of it; verify processor tests show it is skipped with `SkipTMDB`, skipped when TMDB is disabled, and that an error in the step leaves the run status unchanged
- [x] 3.4 Verify idempotence and interruption safety with a test that cancels the step midway, asserts the stored rows remain, and shows a second run fetches only the remaining titles
- [x] 3.5 Update `docs/RATINGS.md` (TMDB scores are now pre-fetched in bulk during `process`, MDBList stays lazy and per item, how to read the coverage hint) and verify the "never during process" statement is corrected and no MDBList claim changed

## 4. Suggestions API

- [x] 4.1 Define the response DTOs (`SuggestionEntry` with `item`, `media_type`, `tmdb_id`, `score`, `votes`, `weighted_rating`; the paginated envelope with a `coverage` object) in `internal/api/dto.go` and verify the package compiles (`go build ./...`)
- [x] 4.2 Implement the candidate query (one aggregate returning media type, TMDB id, representative line id as `MAX(id)` of `processed` lines, latest `processed` `created_at`, stored score, votes) and verify SQLite tests cover every eligibility scenario: possessed by `downloaded`, by `downloading`, ignored `failed`/`cancelled`, unmatched items, one entry per series and per movie with several lines
- [x] 4.3 Implement the ranking in Go: per-media-type `C` (mean of score/10) and `m` (median votes) over all eligible scored titles, weighted rating, exclusion of unscored and zero-vote titles, deterministic tie-break; verify unit tests for the 9.2-on-14-votes versus 8.4-on-600-votes example, per-type priors independent of the `type` filter, and stable pagination with no duplicate or skipped title
- [x] 4.4 Implement the `type` and `recent` parameters (7-day window on `created_at`, not `processed_at`, with a re-processed old item not becoming recent), the `limit`/`offset` slicing, the coverage counts and the page's item loading through the existing item mapper; verify tests for a series with a new episode, an old item re-processed today, an invalid `type` returning `400`, and equal weighted ratings with and without `recent`
- [x] 4.5 Register `GET /api/v1/suggestions` in the `/api/v1` group and verify an API handler test: default request shape, empty list with coverage 0 scored when no score exists, and no call to the TMDB client or ratings service (fake that fails if invoked)
- [ ] 4.6 Verify against the live database in read-only mode (through the existing port-forward) that the candidate query returns about 16,000 eligible titles and runs in roughly the measured 240 ms, recording the timing in the PR description

## 5. Frontend data layer and navigation

- [x] 5.1 Add the suggestion types to `frontend/src/types.ts` and `getSuggestions` to `frontend/src/services/api.ts`, and verify `api.test.ts` covers the query string for each `type` and `recent` combination
- [x] 5.2 Add the `suggestions` i18n namespace in `locales/en` and `locales/fr` (page title, zone title, media type labels, score and votes text, coverage hint, empty states, error and retry) plus the `tabs.suggestions` label, register it in `i18n/index.ts`, and verify a new `suggestionsLocaleParity.test.ts` asserts identical keys in both languages
- [x] 5.3 Implement `useSuggestions` (parallel zone and list requests, type persisted under its own `localStorage` key and read before the first request, reload on type change and on demand) and verify hook tests for the default type, a remembered type, a type change resetting the page to the first, and a failed request exposing a retry
- [x] 5.4 Register `suggestions` in `VALID_TABS`, the tab label map and the mobile bottom bar of `App.tsx` with a `lucide-react` icon, inserted after Playlist; verify `App.test.tsx` covers `?tab=suggestions`, persistence of the active tab, and that the mobile bar shows the new entry with the others

## 6. Suggestions page UI

- [x] 6.1 Implement `SuggestionCard` (title and year, movie or series label, genres, TMDB score percentage and vote count, keyboard-activatable, no poster, no inline style or hard-coded color) and verify component tests for a movie and a series card, keyboard activation, and that no `<img>` is rendered
- [x] 6.2 Implement `SuggestionsTab` with the media type selector, the "Recently processed" zone (hidden when empty) and the paginated ranked list using the existing pagination control; verify component tests for zone shown and hidden, switching type reloading both lists on page 1, and paging keeping the zone unchanged
- [x] 6.3 Add the score coverage hint (shown only while scored is below eligible) and the loading, "scores not computed yet", "no suggestion for this type" and error-with-retry states; verify component tests for each state and for the hint disappearing when everything is scored
- [x] 6.4 Open the existing `MediaOccurrenceDrawer` with the entry's representative item on card activation and reload both lists when the drawer closes; verify a test that opens the drawer from a card and that a title absent from the reloaded response disappears
- [x] 6.5 Style the page for desktop and for viewports below 768px (stacked cards, tappable areas of at least 44px, compact pagination, no horizontal scroll) using only existing tokens and classes; verify through `npm run lint`, `npm run build`, and a visual check at 1280px and 390px widths in the local dev environment

## 7. Integration checks

- [ ] 7.1 Run `make test`, `make lint` and `go vet ./...` and verify they pass
- [x] 7.2 Run `npm run lint`, `npm test` and `npm run build` in `frontend` and verify they pass
- [x] 7.3 Run `openspec validate add-suggestions-page --strict` and verify it reports the change valid
- [x] 7.4 In the local worktree environment, run `stalkeer process` against test data with a TMDB key, then open the Suggestions tab and verify scored titles rank as expected, the highlight zone lists recent titles first, the coverage hint shows partial then complete progress, and opening a card shows the same TMDB score in the sidepanel

## 8. Revision: bounded list and Radarr/Sonarr exclusion

- [x] 8.1 Add `suggestions.max_results` (default 100) to the configuration with its environment binding, list it in the README configuration table and `config.yml.example`, and register it as a file/environment-only key in the settings registry; verify a config test loads the default and an environment override and `go test ./internal/config/... ./internal/settings/...` passes
- [x] 8.2 Apply the cap in the suggestions handler after ranking, the `type`/`recent` filters and the library exclusion, so `total`, `total_pages` and pagination describe the bounded set and an offset at or beyond the cap returns an empty page; verify handler tests for a catalogue larger than the cap (5 pages, empty 6th), fewer titles than the cap, coverage unchanged by the cap, and excluded titles replaced by the next ranked ones
- [x] 8.3 Add the optional `tmdbId` field to the Sonarr series struct and verify a client test decodes a payload with and without it
- [x] 8.4 Implement the library snapshot in `internal/api` (Radarr movie TMDB ids, Sonarr series TVDB and TMDB ids; clients built from the effective settings; 10-minute expiry; one in-flight refresh per service; 10 s timeout; status `applied`, `not_configured` or `unavailable`; no reuse of an expired snapshot after a failure); verify tests with fake Radarr and Sonarr servers for each status, for reuse within the expiry (single upstream call for several requests), for concurrent refreshes collapsing into one call, and for `GET`-only traffic
- [x] 8.5 Apply the exclusion in the handler: movies by `tmdb_id`, TV shows by `tvdb_id` or `tmdb_id`, no title/year fallback, any presence excludes, same result for `recent=true` and the full list, priors and coverage computed before the exclusion; verify tests for a movie known but not downloaded, a downloaded movie, a series matched by TVDB, a series matched by TMDB only, an unmatchable series staying listed, and unchanged weighted ratings when a library is unavailable
- [x] 8.6 Add the `library` object (`radarr`, `sonarr` statuses) to the response DTO and the handler; verify handler tests for `applied`, `not_configured`, an unreachable Radarr still answering `200`, and the mixed case
- [x] 8.7 Add the `library` type to `frontend/src/types.ts` and the hook, a library-unavailable notice in `SuggestionsTab` shown only for `unavailable`, and its strings to the `suggestions` namespace in `en` and `fr`; verify component tests for the notice with Radarr unavailable, with `not_configured` and with both `applied`, the locale parity test, and a pagination test capped at 5 pages
- [x] 8.8 Update `docs/RATINGS.md` (or the suggestions docs) with the cap and the Radarr/Sonarr exclusion, including the series matching limit and the unavailable behaviour, and do a visual check of the notice and the bounded pagination in the local environment at 1280px and 390px
- [x] 8.9 Re-run `make test`, `go vet ./...`, `npm run lint`, `npm test`, `npm run build` and `openspec validate add-suggestions-page --strict` after the revision and verify they pass (tasks 7.1 to 7.3 apply to the final state)

## Workflow follow-up

- After deploying, confirm on the live instance that `media_ratings` was created by the startup migration and that the coverage hint advances with each nightly `process` run.
- After the first full backfill, review the resulting ranking and decide whether `m` should move from the median to a higher percentile (see design Open Questions).
- After this revision is implemented, study how to renew the Best rated list over time (see design Open Questions); it is intentionally not part of this change.
- Archive the change once the project's review requirements are satisfied, then verify the synced main specs.
