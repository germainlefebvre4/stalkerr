# Design

## Context

See proposal.md for the motivation. Current state:

- The list handlers fill `poster_path` only from the local database (`internal/api/radarr_sonarr_handlers.go`).
- The Radarr and Sonarr client structs read no image.
- The TMDB client caches every successful response in memory for its lifetime, and the server builds it once.
- `/api/v1` answers `Cache-Control: no-store`. The frontend calls it with relative URLs and has no service worker.

Verified on the source of the versions in use (Radarr v6.4.4.10685, Sonarr v4.0.20.3012):

- Radarr's movie list carries `Images`, and the local URL rewrite leaves `RemoteUrl` unchanged.
- Radarr's metadata service returns posters as `https://image.tmdb.org/t/p/original/<file>.jpg`.
- Sonarr's metadata service returns posters from `artworks.thetvdb.com`, so Sonarr's own images are not usable without a new image host.

Verified on TMDB: `/find/81189?external_source=tvdb_id` returns one `tv_results` entry carrying `poster_path`.

Radarr's image fields are `coverType`, `remoteUrl` and `url`, with `poster` in lower case: observed on a running Radarr 6.0.4.10291 (the test sample comes from it) and matching the `MediaCover` schema of the v6.4.4.10685 OpenAPI definition. No instance of the versions in use was called; the running Sonarr was 4.0.16.2944.

## Goals / Non-Goals

**Goals:**

- No added latency on either list.
- No new external image host, no API key in the browser.
- Stored posters keep priority, since they follow the configured TMDB language and manual associations.

**Non-Goals:**

- Using TheTVDB artwork or proxying Radarr/Sonarr image files.
- Persisting artwork in the database.
- Looking up on TMDB a movie for which Radarr reports no TMDB poster.
- Supporting Sonarr v3.

## Decisions

### Movies: read the poster path out of Radarr's `RemoteUrl`

The Radarr client reads `images[]`. When the cover type is `poster` (compared without case) and `RemoteUrl` is on `image.tmdb.org`, the last path segment, prefixed with `/`, is the `poster_path`. The handler uses it only when the local movie has none.

Alternative: ask TMDB by `tmdbId`. It costs one call per movie and needs a key, for the same artwork.

### Series: a lookup the browser makes per row

`GET /api/v1/posters/series/{tvdbId}` answers with a redirect. The row's lazy `<img>` points at it, so the browser defers off-screen rows and the existing image error fallback covers every failure. The route takes an integer and builds the target URL itself, so it cannot be used to redirect elsewhere.

Resolution order: local `tv_shows` rows with that `tvdb_id` and a poster (lowest ID, for a stable answer), then TMDB. The local step also covers a series present in the playlist only through unmonitored episodes.

Alternatives:

- Resolve inside the list request: at 4 requests per second, a cold page of 20 unmatched series adds about 5 s, and 50 about 12 s.
- A second JSON endpoint for a page of posters: one more frontend state and request cycle, and no per-row deferral.
- Sonarr's TheTVDB URL: needs a new image host.
- A Go proxy of Sonarr's local covers: the only keyless option, but it streams image bytes through the API.

### TMDB lookup by TVDB ID

`/find/{tvdbId}?external_source=tvdb_id`, taking the first `tv_results` entry, whose `poster_path` is used as is: no series details call is needed.

Alternative: Sonarr v4 also reports `tmdbId`, which the existing details call accepts directly. It was not chosen because the route would then have no identifier shared with the local database, and a series Sonarr could not map to TMDB would get no poster.

### Cache: the TMDB client's own

It already keeps successful answers, empty ones included, until restart, and keeps no error. No second cache. The list's manual refresh does not clear it.

The handler overrides `no-store` on the redirect with `private, max-age=86400`. Errors keep `no-store`, so a newly configured key takes effect at once.

### Rate limit under concurrency

`lastRequestAt` is read and written without a lock, so simultaneous requests would all pass at once. Each request reserves its slot under a mutex, then sleeps outside it. This makes the client meet the existing `tmdb-rate-limiter` spec; no delta there.

A list asks for many posters at once, which would line them all up ahead of a manual search. Poster lookups therefore queue for a slot one at a time, and one whose browser request is cancelled leaves the queue without calling TMDB.

### Frontend

`usePosterUrl` accepts a fallback URL used only when there is no `poster_path`; a stored path that fails to load still shows the ink. A list row forgets a failure when the list is loaded again. `PosterSlab` and `TitleHero` pass it through. The panels use the detail's poster, then the row's, then the lookup.

## Risks / Trade-offs

- [On HTTP/1.1, queued poster requests can occupy the browser's connections and delay other API calls on a cold page] → lazy loading limits them to visible rows; cached answers return at once. Accepted.
- [The panel hero takes its poster layout before a lookup answers 404, then collapses to the ink block] → accepted: only titles with no poster anywhere.
- [A movie's poster can change once it is matched, Radarr's and TMDB's choice differing] → accepted: the stored one wins.
- [Arbitrary TVDB IDs grow the TMDB client cache and spend quota] → same exposure as the existing TMDB search route; the rate limit still applies.
- [The first poster requests after a restart call TMDB again] → accepted: one small call per series.
