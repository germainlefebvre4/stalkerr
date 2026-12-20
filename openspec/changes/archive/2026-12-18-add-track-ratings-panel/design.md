# Design

## Context

See `proposal.md` for motivation and `specs/` for the behavior contract. Facts about the current code that shape the approach:

- `MediaOccurrenceDrawer.tsx` renders the TMDB section from `item.movie` / `item.tvshow`; the same component serves the Playlist tab and the Radarr/Sonarr tab, so one change covers both.
- `tvshows` rows are **per episode** (`season`, `episode` columns), while a rating belongs to the series. Anything stored on `Movie`/`TVShow` rows would be duplicated per episode and trigger one upstream call per episode viewed.
- The TMDB client already returns `vote_average` in `MovieDetails` / `TVShowDetails` but does not map `vote_count`, and nothing persists either. The API server holds a possibly-nil `tmdbClient` (nil when TMDB is disabled or has no key) and has an in-process response cache and a rate limiter.
- Handlers read runtime settings with `settings.Effective()` on each request, so a new setting can take effect without a restart; `tmdb.*` fields are restart-required only because the client is built once at boot.
- MDBList (verified from a real response for `/tmdb/show/247718`): `ratings[]` entries `{source, value, score, votes, url}` with sources `tomatoes` (also `fresh`), `popcorn`, `tmdb`; sources without data stay in the array with `null` values; RT `url` is a relative path (`/tv/mobland`, and `/m/interstellar_2014` for movies). Verified on live responses during implementation: `url` is not always a string (it is an integer for `imdb`), so entries are decoded one by one and only `tomatoes` / `popcorn` are read; a malformed entry is treated as absent. Free tier: 1,000 requests/day; caching allowed up to 7 days for personal use; attribution "Data via MDBList" required.

## Goals / Non-Goals

**Goals:**
- One upstream lookup per movie or series, shared by all episodes and by repeated drawer openings.
- Stay inside MDBList's free quota and caching terms for a self-hosted instance using its owner's key.
- Never degrade the drawer: ratings are strictly additive and failures are invisible to the user.

**Non-Goals:**
- No ratings in the playlist table, grouped views, filters or sorting.
- No background prefetch or backfill of ratings, and no call to MDBList from `stalkeer process`.
- No IMDb, Metacritic, Letterboxd or Trakt badges, although MDBList returns them.
- No per-season ratings and no "Test connection" for MDBList.
- No persistence of the TMDB score on `Movie`/`TVShow` rows.

## Decisions

### D1. Separate cache table keyed by `(media_type, tmdb_id)`
New model `MediaRating` (`media_ratings`): unique index on `(media_type, tmdb_id)`, nullable `tmdb_score` / `tmdb_votes`, `rt_critics_score` / `rt_critics_votes` / `rt_critics_fresh`, `rt_audience_score` / `rt_audience_votes`, `rt_path`, and two timestamps `tmdb_fetched_at` and `mdblist_fetched_at` (the two sources refresh independently and a missing MDBList key must not make the TMDB part look stale).
*Alternative:* columns on `Movie`/`TVShow`. Rejected: per-episode duplication causes N upstream calls for one series. *Alternative:* in-memory cache only. Rejected: lost on restart, which wastes a 1,000/day quota.

### D2. Lazy fetch behind `GET /api/v1/items/:id/ratings`
The handler resolves item → movie/TV show → `(type, tmdb_id)`, then a small service decides per source whether the cached part is fresh. The endpoint is keyed by item id like the rest of the items API, so the drawer needs no knowledge of TMDB ids. A `singleflight` group keyed by `(type, tmdb_id, source)` collapses concurrent opens (including several episodes of one series) into one call.
*Alternative:* fetch during enrichment/backfill. Rejected by the user: a large library would blow the 1,000/day quota and needs a multi-day backfill job.

### D3. TMDB score from TMDB, RT from MDBList
The TMDB part calls the existing `tmdbClient` details endpoint (response is also memoized by the client), mapping the new `vote_count`; the percentage is `round(vote_average * 10)`; `vote_count == 0` means no score. The RT part calls MDBList. MDBList's own `tmdb` entry is ignored so TMDB data stays available without an MDBList key and both values come from the authoritative source.
*Alternative:* take all three from MDBList. Rejected: TMDB score would disappear for users without an MDBList key.

### D4. MDBList client: small, isolated package
`internal/external/mdblist` with `GetMovieRatings(tmdbID)` / `GetShowRatings(tmdbID)` returning only the fields we use. Characteristics: base URL override for tests (like `tmdb.SetBaseURL`), explicit ~5s timeout, key in the `apikey` query parameter and never logged (errors are built from status/kind, not from the request URL), classification into `ok | not_found | unauthorized | rate_limited(retryAfter) | unavailable`. A package-level backoff timestamp, set from `Retry-After` on 429, short-circuits calls until it elapses. No retry loop: the next drawer open retries naturally.
The client is constructed per request from `settings.Effective().MDBList.APIKey` (cheap: it holds a key and an `http.Client`), which gives immediate effect without a restart.

### D5. Freshness and stale-serving rules
Fresh for 72h; between 72h and 7 days a failed refresh serves the cached RT values; older than 7 days they are dropped (MDBList's caching limit). Successful "unknown title" / "no RT data" answers are stored as a cache row with null scores and a current `mdblist_fetched_at`, so absent titles cost one call per 72h. Transient failures (timeout, 5xx, 429, network) write nothing.
*Alternative:* 7-day fresh TTL. Rejected: leaves no room to serve stale data on failure within the allowed window.

### D6. Response shape
```
{
  "tmdb":            {"score": 86, "votes": 1386},                       // omitted if unknown
  "rotten_tomatoes": {
      "tomatometer":  {"score": 84, "votes": 68,   "fresh": true},       // omitted if unknown
      "popcornmeter": {"score": 76, "votes": 1000},
      "url": "https://www.rottentomatoes.com/tv/mobland"                 // omitted unless safe
  },
  "rotten_tomatoes_status": "ok" | "not_configured" | "unavailable"
}
```
`rotten_tomatoes_status` is informational (diagnostics, possible future UI hint); the UI does not surface errors. The RT link is built server-side as fixed origin + path, and only when the path starts with a single `/`. The frontend therefore never concatenates untrusted upstream text into a URL.

### D7. Frontend: hook + presentational component
`useItemRatings(itemId, enabled)` in `frontend/src/hooks` calling a `getItemRatings` function in `services/api.ts`, using an abort signal / request-id guard so a response for a previously selected item is discarded. A `RatingsBadges` component renders the row inside the drawer's TMDB card (below the title/genres block), with a fixed-height placeholder while loading. Badge state comes from props only, which keeps it unit-testable.
Icons: SVG files under `frontend/src/assets/icons`, imported like the existing `radarr.svg` (fresh/rotten tomato, full/spilled popcorn, TMDB mark), so the `refonte-charte-graphique-ui` restyle does not require changes to them. Fresh/rotten threshold is 60% for both RT meters; `tomatoes.fresh` from MDBList is exposed but the UI derives state from the score for both meters, so the rule is uniform.
The TMDB badge is deliberately not a link in the drawer (the TMDB card already has a "TMDB" button); `RatingsBadges` keeps an optional `tmdbUrl` prop for other uses but the drawer does not pass it. Percentages use localized number formatting; tooltips use Radix Tooltip (already a dependency).

### D8. Configuration surface
`mdblist.api_key` added to `config.Config` (`MDBListConfig`), env `MDBLIST_API_KEY` (same alternatives mechanism as the TMDB key), registered in `internal/settings/registry.go` as `KindString`, `Sensitive: true`, **not** `RestartRequired` (see the `app-settings` delta). Frontend: `MDBLIST_FIELDS` in `settingsFieldGroups.ts` and a card in `IntegrationsSection`. Deployment: `config.yml.example`, `.env.example`, `docker-compose.yml` (api service environment), Helm optional secret key `mdblist-api-key` injected as `MDBLIST_API_KEY` (the name the application reads; a `STALKERR_` prefix would be ignored) when `secrets.mdblistApiKey` is set or an `existingSecret` is used (`optional: true`).

## Risks / Trade-offs

- **MDBList is a third-party, quota-limited service** → lazy fetch, 72h cache, negative caching, `Retry-After` backoff, and full degradation to TMDB-only.
- **Latency on first open of a title** (up to the 5s timeout) → the drawer never waits on it (placeholder reserved, content and actions usable); the TMDB part is memoized by the TMDB client.
- **Rotten Tomatoes naming and logos are trademarks** → icons are simple SVG renditions rather than the official artwork, labels use the source's plain name, and links point to the original sources; attribution to MDBList is displayed as its terms require. Revisit if the project wants official assets.
- **Movie RT paths** → verified on live data: `/m/<slug>` (for example `/m/matrix`). The link remains optional and strictly validated as a relative path; if the format ever differs, only the link is lost, not the score.
- **`popcorn.votes` is a rounded tier, not an exact total** (observed 1000, 5000, 50000, 100000, 250000) → the tooltip words it as "N+ audience ratings"; critics votes (`tomatoes.votes`) are exact.
- **MDBList's key is in the query string** → never log request URLs, build error messages from status and kind only, and test that no log line or response contains the key.
- **Stale rows older than 7 days remain in the table** → they are ignored by reads and overwritten on the next successful refresh; no purge job is added (small table, one row per title).
- **Terms for non-personal use** (public display needs a paid tier and a central backend) → out of scope; the design targets a self-hosted instance with its owner's key, and the README documents this.

## Migration Plan

1. Deploy: `AutoMigrate` creates `media_ratings`; no data migration, no backfill, existing tables untouched.
2. The feature is inert for RT until `mdblist.api_key` is set; the TMDB badge appears immediately for matched items.
3. Rollback: revert the release; the extra table is unused and may be dropped manually. No other schema or data change needs reversing.

## Open Questions

- None remaining. Resolved during implementation: popcorn votes are rounded tiers and are displayed as "N+ audience ratings".
