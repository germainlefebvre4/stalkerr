# Design

## Context

See `proposal.md` for the motivation and `specs/` for the requirements. Facts that shape the approach, measured on the live instance (Postgres, namespace `jellyfin`) and in the code:

- **Volumes.** About 450,000 `processed_lines` rows resolve to roughly 11,000 distinct movies and 4,900 distinct TV shows (a movie has about 4 lines, a series has one line per episode). Eligible titles per the specs number about 11,000 movies and 4,900 series; 145 of them (76 movies, 69 series) got a `processed` line in the last 7 days. The aggregate that derives eligibility from `processed_lines` takes about 240 ms.
- **No scores stored.** `movies` and `tvshows` hold no vote data. `media_ratings` (keyed by media type + TMDB id, with `tmdb_score` as an integer percentage, `tmdb_votes` and an independent `tmdb_fetched_at`) exists in the code but the live instance predates it; `AutoMigrate` creates it on the next deploy. Today it is filled only when the details sidepanel of an item is opened.
- **TMDB client.** One shared client with a 4 req/s limiter (the documented TMDB limit is 40 requests per 10 s), an in-memory cache, retries, a circuit breaker and `Retry-After` handling. A rate-limit failure surfaces as a plain error string after the retries.
- **`process` job.** A daily CronJob with `activeDeadlineSeconds: 3600`. It already runs a rich-metadata backfill at its end, gated by `SkipTMDB` and the presence of a TMDB client. `processed_at` is rewritten when a line is updated; `created_at` is preserved.
- **Test database is SQLite, production is Postgres.** SQL used by the new code must run on both.
- **Radarr / Sonarr clients.** `internal/external/radarr` and `internal/external/sonarr` already list the whole library (`GetAllMovies`, `GetAllSeries`). A Radarr movie carries `tmdbId`, `monitored` and `hasFile`; a Sonarr series carries `tvdbId` (the client struct has no `tmdbId` yet, although Sonarr v4 returns one; the target instance runs Sonarr v4). `movies.tvdb_id` and `tvshows.tvdb_id` are optional columns filled by the `enrich-tvdb` job. The API already builds these clients from the effective settings in `radarr_sonarr_handlers.go`.
- **Frontend.** Tabs are declared in `App.tsx` (`VALID_TABS`, label keys, a mobile bottom bar). The details sidepanel (`MediaOccurrenceDrawer`) takes a full playlist item and already contains the force-download action. `lucide-react` is installed. The in-flight change `refonte-charte-graphique-ui` reworks the navigation shell.

## Goals / Non-Goals

**Goals:**
- A ranking that is cheap to serve (stored data only, no upstream call at request time) and consistent with the number shown in the item details.
- A backlog of about 16,000 titles scored without ever threatening the `process` job deadline or TMDB's rate limit.
- SQL that runs unchanged on SQLite (tests) and Postgres (production).
- A page that can be merged independently of the UI redesign with a minimal conflict surface.

**Non-Goals:**
- Rotten Tomatoes / MDBList scores, reviews or comments, posters, a direct download action on the card.
- Persisting backfill statistics on `processing_logs` or exposing them on the Home dashboard; the run log line and the page's coverage hint are enough for now.
- A UI setting for the backfill bounds (config file and environment only).
- Caching the ranked set between requests (revisit only if measurements ask for it, see Open Questions).
- Changing how matching, enrichment or the existing rich-metadata backfill work.
- Renewing or rotating the Best rated list so it does not keep showing the same titles: studied separately once this revision is in place (see Open Questions).
- Skipping Radarr/Sonarr titles in the ratings backfill: they are still scored, which keeps the coverage hint equal to the backfill progress.
- Fuzzy matching of Sonarr series by title and year.

## Decisions

### 1. Reuse `media_ratings`, no new table and no columns on `movies` / `tvshows`

The TMDB part of `media_ratings` already has the right key, the right fields and the right "no data" encoding, and the service already writes it (`persistTMDB`). Reusing it means the suggestions page and the item details read the very same row, so the two numbers can never disagree, and a title scored by the backfill is not looked up again when the sidepanel opens within 72 hours.

*Alternatives:* score columns on `movies` / `tvshows` were rejected because `tvshows` holds one row per episode (a rating belongs to the series, so it would be duplicated hundreds of times and could drift); a dedicated suggestions table was rejected because it would duplicate `media_ratings` and create a second source of truth.

The stored score is the integer percentage (`vote_average × 10`, rounded), so the ranking uses `R = tmdb_score / 10`. A 0.1-point resolution is sufficient for ranking.

### 2. One aggregate query for eligibility, ranking in Go

A single query derives the candidate set from `processed_lines`, joined to `movies` / `tvshows` and left-joined to `media_ratings`, grouped by (media type, TMDB id):

- keep groups with `MAX(CASE WHEN state = 'processed' …) = 1` and `MAX(CASE WHEN state IN ('pending','downloading','organizing','downloaded') …) = 0`;
- project the representative line id (`MAX(id)` over the group's `processed` lines), the most recent `created_at` of its `processed` lines, and the stored score, votes and fetch time.

The result is about 16,000 small rows. Go then computes, per media type, `C` (mean of `R`) and `m` (median of the vote counts) over scored titles, computes each title's weighted rating, applies the `type` and `recent` filters, sorts (weighted rating, then votes, then media type and TMDB id for a stable order), counts coverage, removes the titles already in the Radarr or Sonarr libraries (decision 7), keeps the best N (decision 8) and slices the requested page. Only the page's representative lines are then loaded with their movie / TV show and mapped to the existing item response.

*Why Go and not SQL:* a median needs `percentile_cont`, which SQLite lacks, so the tests could not exercise it; computing the priors in Go keeps every SQL construct portable and makes the formula directly unit-testable. At this volume the cost is negligible (about 16,000 rows, one sort).

*Why `MAX(id)` for the representative line:* ids grow with insertion and `created_at` is set at insertion and preserved on update, so the highest id among a title's `processed` lines is its most recently created one, without a window function.

*Measured cost:* the eligibility aggregate runs in about 240 ms on the live database, so a request costs roughly 300 to 400 ms. The page issues two requests per view (zone and list), which is acceptable for a page opened occasionally.

*Alternatives:* ranking in SQL (dialect-specific, harder to test) and a materialized suggestions table refreshed by `process` (adds a table, staleness and a refresh path, and would hide a title's change of state, such as a download, until the next run) were rejected.

### 3. Weighted rating priors are per media type, over all eligible scored titles

Movies and TV shows have different vote distributions (series typically gather fewer votes), so a single pooled `m` would systematically favor one type. `C` and `m` are computed per media type, over all eligible scored titles, and do not depend on the `type` or `recent` filters, so a title's weighted rating and rank are identical in the zone, in the full list and under any filter. The weighted rating is exposed in the response so this can be asserted and debugged.

*Alternative:* fixed constants (for example `C = 6.5`, `m = 300`) were rejected: the production vote distribution is unknown until the first backfill, and constants would silently drift as the catalogue changes. A title with no usable score is excluded rather than ranked at `C`, which would place unknown titles in the middle of the list.

### 4. Backfill: a step at the end of `process`, bounded and prioritized

A new step runs right after `BackfillRichMetadata`, under the same gate (`!SkipTMDB` and a TMDB client). It lives in the ratings package, next to the cache rules, and is called from the processor with the processor's TMDB client.

- **Selection.** The same eligibility as the suggestions, left-joined to `media_ratings`: titles with no `tmdb_fetched_at`, or with one older than 30 days. Ordered by three buckets: (0) never fetched with a `processed` line created in the last 7 days, (1) other never fetched, most recent line first, (2) stale, oldest fetch first. A `LIMIT` of the per-run cap bounds the selection query.
- **Execution.** Strictly sequential, through the existing TMDB client (so its limiter, cache, retries and circuit breaker apply, and the step shares the run's 4 req/s with matching). Each title's result is stored as soon as it arrives, so a killed job loses nothing.
- **Bounds.** A maximum number of titles (default 2,000) and a time budget (default 10 minutes); the first reached ends the step. At 4 req/s, 2,000 titles take about 8 minutes, so the two bounds agree by default and the budget is a guard for a slow TMDB. The backlog of about 16,000 titles is resolved in about 8 runs, and the 145 recent titles are scored in the first one (about 36 s).
- **Single lookup per title.** The selection is grouped by (media type, TMDB id), so a series' hundreds of episode rows cost one lookup.
- **TMDB-only refresh.** The TMDB branch of the existing per-item lookup is extracted into a method that fetches details, applies `UserScorePercent` (zero votes stores "no data") and persists, without touching the MDBList code. The lazy per-item path and the batch step both call it, so conversion and persistence cannot diverge. The existing `singleflight` key is shared so a batch lookup and a concurrent sidepanel lookup of the same title collapse into one.
- **Failures.** A failed lookup stores nothing and the step moves on. When the client reports a rate limit or an open circuit the step ends for the run. Today those conditions are only recognisable by an error string and a status accessor; the client gets a typed sentinel error for the rate-limit case (the message text is unchanged) so the step does not match strings.
- **Configuration.** Two new `tmdb` keys in `config.yml` with environment equivalents (per-run cap, time budget), defaults above, documented in the README configuration table. They are not added to the Helm chart's required values.
- **Reporting.** One summary log line per run (selected, scored, no data, failed, remaining unscored). Persisting these counters is a non-goal.

*Alternatives:* a dedicated `stalkeer enrich ratings` command and CronJob (the pattern of `enrich tvdb`) was rejected for v1: it adds a chart resource and a schedule to keep in sync, whereas the nightly `process` already has the client, the gate and the metadata-backfill precedent. It stays a clean follow-up if the step ever needs to run on its own. Scoring at match time was rejected because it would add a lookup to the hot matching loop for titles that are possibly never suggested. Scoring lazily in the API when the page loads was rejected: 16,000 lookups at 4 req/s cannot happen in a request.

### 5. API shape

`GET /api/v1/suggestions?type=all|movie|tv&recent=true|false&limit&offset`, registered in the `/api/v1` group with the other list endpoints and using the existing `limit`/`offset` parsing and `PaginatedResponse` envelope, extended with a `coverage` object (`scored`, `eligible`). Each entry holds `item` (the existing item response of the representative line), `media_type`, `tmdb_id`, `score`, `votes` and `weighted_rating`. An invalid `type` returns the standard `400` error body. The response also carries a `library` object with one status per service (`radarr`, `sonarr`: `applied`, `not_configured` or `unavailable`). The handler never touches the TMDB client or the ratings service and registers no side effect; the only upstream traffic it can cause is the read-only snapshot refresh of decision 7.

*Alternative:* two endpoints (list and highlights) were rejected: one endpoint with `recent` shares the eligibility and priors code and guarantees identical ranks.

### 6. Frontend

- A `SuggestionsTab` component and a `useSuggestions` hook issue two requests in parallel when the tab is shown or the type changes: the zone (`recent=true`, 12 entries, no pagination) and the list (page size 20, offset from the existing pagination control).
- Cards are keyboard-activatable elements (not links) built from the existing card/token classes, with no poster, no inline styles and no hard-coded colors, so the redesign's token layer applies to them for free. The score reuses the existing rating display where it fits.
- Activating a card opens the existing `MediaOccurrenceDrawer` with `entry.item`. The lists reload when the drawer closes, so a title downloaded from it disappears.
- The type selection is stored under its own `localStorage` key and is initialised before the first request, so the page never flashes the wrong type.
- `suggestions` is added to `VALID_TABS`, the tab label map and the mobile bar with a `lucide-react` icon. It is inserted after Playlist. English and French catalogs are added as a `suggestions` namespace plus a `tabs.suggestions` label, with a parity test in the style of `playlistLocaleParity.test.ts`.
- `frontend-responsive-layout` is not modified: its mobile-tab requirement already states that every tab not marked desktop-only joins the bottom bar. The new page adds its own mobile requirement in `frontend-suggestions-page`.

### 7. Library exclusion through a short-lived snapshot of Radarr and Sonarr

The handler excludes every title that is already in a Radarr or Sonarr library. A snapshot owned by the API server holds, per service, the set of identifiers: Radarr movies by `tmdbId`, Sonarr series by `tvdbId` and by `tmdbId` when present (the optional field is added to the Sonarr client struct). It is built from `GetAllMovies` / `GetAllSeries` with the clients created from the effective settings, expires after 10 minutes, and is refreshed under a per-service lock held while the library is read, so concurrent requests (the zone and the list of one page view) wait for one upstream call and then reuse its result.

- **Matching.** A movie matches on `movies.tmdb_id`. A TV show matches on `tvshows.tvdb_id` against the Sonarr TVDB set, or on `tvshows.tmdb_id` against the Sonarr TMDB set. There is no title/year fallback: a false exclusion silently hides a good suggestion, whereas a series that cannot be matched merely stays suggested.
- **Any presence excludes.** Monitored or not, with files or not: a title Radarr or Sonarr already knows is part of the pipeline.
- **Applied after ranking.** The priors `C` and `m` and the coverage are computed over all eligible scored titles first, then the library titles are removed, then the cap applies. A title's weighted rating therefore does not depend on whether a library could be read.
- **Status per service.** `not_configured` when the settings hold no URL or key (nothing is excluded and the page shows no notice, since there is nothing to correlate), `unavailable` when the service is configured but the call failed or timed out (10 s), `applied` otherwise. On `unavailable` the list is served without that exclusion; an expired snapshot is not reused, so the response never silently mixes a stale library with a fresh ranking.
- **Failure window.** A failed read is remembered for 30 seconds, so a service that is down is not retried (and waited for, up to the 10 s timeout) by every request of every page view. The snapshot is also dropped when the service's URL or key changes.
- **Cost.** One `GET` per configured service every 10 minutes at most; a library of a few thousand entries is a small payload, and the set is built once per refresh.

*Alternatives:* querying Radarr/Sonarr per candidate (`GetMovieByTMDBID`) was rejected, since a page needs up to 100 lookups; keeping a persistent copy in the database was rejected as a second source of truth that would also need a sync job; reusing the per-process `sonarrMatchCache` was rejected because it caches playlist-match status of monitored series, not library membership.

### 8. A bounded ranking

The ranked set is limited to the best N titles (`suggestions.max_results`, default 100; file and environment only, like the backfill bounds), taken after ranking, the `type` and `recent` filters and the library exclusion. `total` and `total_pages` describe the bounded set, pagination happens inside it and an offset at or beyond N returns an empty page. The coverage is not affected by the cap. Applying the cap after the exclusion keeps the list full when some of the top titles are already in a library.

*Alternative:* capping before the library exclusion was rejected: owning 20 of the top 100 would leave 80.

## Risks / Trade-offs

- **[Partial ranking while the backlog drains]** The first week's ordering covers only scored titles, so a great title may be missing for a few nights. → Recent titles are scored first (the highlight zone is complete after one run) and the page states how many titles are scored out of how many.
- **[Median vote count may be low on niche content]** A small `m` flattens the weighting. → `m` is derived from real data rather than fixed; once the first backfill completes, compare the resulting ranking with a higher percentile and adjust the constant in code if needed.
- **[Two processes share the TMDB budget]** The `process` job and the API server each own a TMDB client with its own 4 req/s limiter, so concurrent use could briefly exceed TMDB's 40 requests per 10 s. → API-side lookups are sporadic (one per opened item) and the client honours `Retry-After`; the step also stops on a rate-limit error.
- **[Job deadline]** The step runs after matching; if matching consumes nearly the whole 3,600 s, the job is killed before or during the step. → Results are stored per title so nothing is lost; the step is idempotent and resumes next run. The default bounds keep its share to about 10 minutes.
- **[Eligibility query cost]** About 240 ms per request, doubled by the zone request, and growing with the number of lines. → Acceptable now; a short-lived shared cache of the candidate set is the planned mitigation if it becomes noticeable (see Open Questions).
- **[A forced re-process may reset states]** `saveBatch` writes `state = processed` when it updates an existing line, so a forced re-process could make a `downloaded` line `processed` again and bring an owned title back into the suggestions. None of the live lines has been re-processed to date. → Not changed by this work; the possession check at least keeps titles that still have another line downloaded out of the list. Worth a separate fix if forced re-processing is used.
- **[Same-type merge in `App.tsx`]** The redesign changes the same navigation code. → The new tab is a small, additive entry; the second change to land resolves it.
- **[A series Sonarr knows but the catalogue cannot match]** The target Sonarr is v4, so every series carries a `tmdbId` and `tvshows.tmdb_id` is always set: the TMDB id is the primary key of the match and the TVDB id a complement. Only a Sonarr series that has no TMDB id (rare, an entry Sonarr could not resolve) can stay suggested. → Accepted and documented; no title fallback.
- **[Snapshot staleness]** A title added to Radarr or Sonarr stays suggested for up to 10 minutes. → Acceptable; the page's Refresh action cannot force it, and the delay is short.
- **[Brief filter loss during an outage]** When a configured service is unreachable the list is served unfiltered, and an already-owned title can reappear until the next successful refresh. → Chosen over an error page; the response and a notice say so. A future option is to serve the last snapshot, marked as stale.
- **[A bounded list hides the long tail]** Titles ranked below N are not reachable. → Intended; the renewal study will address staleness of the top.
- **[Stale scores]** A stored TMDB score can be up to 30 days old on the page while the item details refresh after 72 hours. → Acceptable for ranking; the details always show the fresher value, and refreshing the same row keeps both consistent.

## Migration Plan

1. Deploy the version containing this change. Startup `AutoMigrate` creates `media_ratings` on the live instance, which predates it; no manual SQL is needed and the table starts empty.
2. The next `process` run begins scoring, recent titles first. Until then the page shows the "scores not computed yet" state.
3. The score coverage hint tells the user when the backlog is done (about 8 nightly runs with the defaults). The operator can raise the per-run cap temporarily, within the job deadline, to drain it faster.
4. Rollback: redeploy the previous version. The `media_ratings` table and its rows are harmless to older code and can stay; the new page and endpoint simply disappear.

## Open Questions

- Whether the shared in-memory cache of the candidate set is needed: decide after measuring the two-request cost of the page on the live instance (the threshold being a noticeable delay, roughly above 500 ms per request).
- How to renew the Best rated list over time so the same titles do not stay on top (for example rotation, an exclusion of titles already shown or dismissed, a random draw among the top K, or a seasonal weighting). To be studied separately after the bounded list and the library exclusion are implemented.
- Whether to switch `m` from the median to a higher percentile once real vote counts are stored (adjustable without changing the specs).
