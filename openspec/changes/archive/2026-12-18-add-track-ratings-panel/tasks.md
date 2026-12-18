# Tasks

## 1. Configuration and settings

- [x] 1.1 Add `MDBListConfig{APIKey}` to `internal/config/config.go` (`mdblist.api_key`, default empty, env `MDBLIST_API_KEY` via `bindEnvWithAlternatives`); verify with a config test that the env var populates the field and that the default is empty
- [x] 1.2 Register `mdblist.api_key` in `internal/settings/registry.go` (`KindString`, `Sensitive: true`, not `RestartRequired`); update `registry_test.go` and `settings_test.go` expectations and verify `go test ./internal/settings/...` passes, including masking and "no restart required" assertions
- [x] 1.3 Document the setting in `config.yml.example`, `.env.example` and `docker-compose.yml` (api service environment); verify `docker compose config` still renders and the new variable appears

## 2. MDBList client

- [x] 2.1 Create `internal/external/mdblist` with `GetMovieRatings` / `GetShowRatings` (`/tmdb/movie/{id}`, `/tmdb/show/{id}`, `apikey` query param, ~5s timeout, overridable base URL for tests), parsing only `tomatoes` and `popcorn` entries and treating null values as absent; verify with `httptest` unit tests using the real `mobland` response shape as fixture
- [x] 2.2 Classify outcomes (`ok`, `not_found`, `unauthorized`, `rate_limited` with `Retry-After`, `unavailable`) and keep a backoff that short-circuits calls until the `Retry-After` delay elapses; verify with tests for 401, 404, 429 (second call makes no HTTP request), 500 and timeout
- [x] 2.3 Ensure the API key never appears in returned errors or log lines (build messages from status/kind, not the URL); verify with a test that asserts the key is absent from error strings and captured log output
- [x] 2.4 Validate the Rotten Tomatoes `url` as a relative path starting with a single `/` and expose it as a path only; verify with tests for `/tv/mobland`, an absolute URL, a protocol-relative `//host` value, and an empty value

## 3. TMDB score

- [x] 3.1 Add `VoteCount` (`vote_count`) to `MovieDetails` and `TVShowDetails` in `internal/external/tmdb/tmdb.go`; verify the existing TMDB tests still pass and a new test decodes `vote_average` and `vote_count`
- [x] 3.2 Add a helper converting `vote_average` and `vote_count` to an optional percentage score (`round(vote_average*10)`, none when `vote_count == 0`); verify with table tests including 8.6 → 86 and zero votes → none

## 4. Ratings cache and service

- [x] 4.1 Add the `MediaRating` model (`media_ratings`, unique `(media_type, tmdb_id)`, nullable score/vote columns, `rt_path`, `tmdb_fetched_at`, `mdblist_fetched_at`) in `internal/models` and register it in `runMigrations` in `internal/database/database.go`; verify with a migration test (pattern of `processing_log_migration_test.go`) that the table is created and existing tables are untouched
- [x] 4.2 Implement the ratings service: per-source freshness (72h), refresh, serving cache younger than 7 days on MDBList failure, dropping RT values older than 7 days, storing null results for "unknown title" but never transient failures, and `singleflight` per `(type, tmdb_id, source)`; verify with unit tests for each rule, including concurrent calls producing a single upstream request
- [x] 4.3 Handle a nil TMDB client and an empty MDBList key (return the available part, `rotten_tomatoes_status: not_configured`), and read the key from `settings.Effective()` on each call; verify with tests that changing the effective key takes effect without rebuilding the server

## 5. API endpoint

- [x] 5.1 Add the response DTOs (`tmdb`, `rotten_tomatoes.tomatometer`/`popcornmeter`/`url`, `rotten_tomatoes_status`) to `internal/api/dto.go`, building the RT link as `https://www.rottentomatoes.com` + validated path; verify with a DTO test for omitted fields
- [x] 5.2 Implement `GET /api/v1/items/:id/ratings` and register it in `internal/api/api.go`, resolving item → movie/TV show → `(type, tmdb_id)`; verify with handler tests for a matched movie, a matched TV show (two episodes of one series trigger one upstream call), an unmatched item and an unknown id (both 404 with no upstream call)
- [x] 5.3 Add handler tests for degradation: no MDBList key, MDBList failure with and without cache, and TMDB disabled; verify each returns 200 with the expected partial payload
- [x] 5.4 Verify `stalkeer process` and metadata backfill make no MDBList request (test asserting no MDBList client use in `internal/processor`); run `go test ./...` and `go vet ./...` clean

## 6. Frontend: data layer and icons

- [x] 6.1 Add `ItemRatings` types to `frontend/src/types.ts` and `getItemRatings(itemId, signal)` to `frontend/src/services/api.ts`; verify with an `api.test.ts` case for the request URL and response parsing
- [x] 6.2 Create `useItemRatings(itemId, enabled)` in `frontend/src/hooks` with abort/stale-response protection and a loading flag; verify with a hook test where a slow response for item A arriving after selecting item B is discarded and a failed request yields empty ratings with no error state
- [x] 6.3 Add SVG icons under `frontend/src/assets/icons` (fresh tomato, rotten splat, full popcorn, spilled popcorn, TMDB mark); verify each imports in a component test and renders at 16-20px without clipping in light and dark themes

## 7. Frontend: ratings row in the drawer

- [x] 7.1 Create `RatingsBadges` (presentational): badge per available score, 60% threshold for fresh/rotten and full/spilled, accessible name `source + percentage`, Radix tooltip with vote count, link only when known (`target="_blank"`, `rel="noopener noreferrer"`), "Data via MDBList" link only when an RT badge is shown; verify with component tests for all-three, TMDB-only, none, threshold edges (59/60), missing link and attribution rules
- [x] 7.2 Integrate into `frontend/src/components/MediaOccurrenceDrawer.tsx` inside the TMDB card for matched items only, with a fixed-height placeholder while loading and no error UI on failure; verify with `DownloadsTab`/`PlaylistTab`/`RadarrSonarrTab` tests (or a drawer test) that the drawer content and action bar stay usable while the request is pending, and that unmatched items trigger no request
- [x] 7.3 Add EN and FR strings (`drawer.ratings.*`: Tomatometer, Popcornmeter, TMDB score, vote tooltips, attribution) to `frontend/src/locales/{en,fr}/playlist.json`; verify both locales render and that the existing i18n key-parity check/test still passes
- [x] 7.4 Manually verify in the running app with a real MDBList key: a series (mobland, via the Playlist tab and via the Radarr/Sonarr tab), a movie (confirm the RT link format and the popcorn vote count wording from design Open Questions), a title with no RT data, no key configured, and mobile width with no layout shift; run `npm run lint`, `npm test` and `npm run build` in `frontend/`

## 8. Settings UI, deployment and docs

- [x] 8.1 Add `MDBLIST_FIELDS` to `frontend/src/settingsFieldGroups.ts`, an MDBList card in `frontend/src/components/IntegrationsSection.tsx` (no test-connection action, no restart indicator) and the matching `groups.mdblist` and `fields.mdblist.*` strings in `settings.json` (EN/FR); verify with `IntegrationsSection.test.tsx` that the card renders, the key is masked and no restart badge appears
- [x] 8.2 Wire the optional Helm secret `mdblist-api-key` (`values.yaml` `secrets.mdblistApiKey`, `templates/secret.yaml`, env `MDBLIST_API_KEY` in `templates/deployment.yaml` when set or when `existingSecret` is used) and update `values.schema.json` and the chart README; verify with `helm template` that the variable is absent by default and present when `secrets.mdblistApiKey` is set
- [x] 8.3 Document the feature in `README.md` and `docs/` (what is shown, the optional MDBList key and free-tier quota, 72h cache, TMDB-only behavior without a key, MDBList's personal-use terms and attribution); verify the documented env var and setting names match the code
- [x] 8.4 Run `openspec validate add-track-ratings-panel --strict` and the project test suites (`make test`, `npm test` in `frontend/`) and verify all pass
