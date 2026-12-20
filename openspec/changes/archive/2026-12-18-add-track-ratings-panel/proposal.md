# Proposal

## Why

The Track Details sidepanel shows a matched item's TMDB title, poster, synopsis and external links, but nothing that tells the user whether the title is any good. Tools in the same ecosystem (Seerr) surface the Rotten Tomatoes Tomatometer and Popcornmeter and the TMDB user score as small icon badges, and users deciding whether to force a download of a movie or series expect the same at-a-glance signal. The data is not available in Stalkeer today: TMDB's `vote_average` is received on every enrichment but never persisted or exposed, and Rotten Tomatoes has no public API.

## What Changes

- Add an authenticated-by-config backend endpoint, `GET /api/v1/items/:id/ratings`, that returns the TMDB user score, the Rotten Tomatoes Tomatometer (critics) and the Rotten Tomatoes Popcornmeter (audience) for the movie or series an item is matched to.
- Fetch scores **lazily**, when the sidepanel is opened for an item, and store them in a new cache table keyed by `(media_type, tmdb_id)` so every episode of a series shares one entry and one upstream call.
- Source the TMDB score from the existing TMDB client (`vote_average` / `vote_count` from the movie/TV details call), so it works without any new credential.
- Source the Rotten Tomatoes scores from the MDBList API (`/tmdb/movie/{id}` and `/tmdb/show/{id}`), using a new optional `mdblist.api_key` setting. Without a key, only the TMDB score is shown.
- Cache entries are fresh for 72 hours and are never served once older than 7 days (MDBList's caching allowance); on MDBList errors or rate limiting, a cached value younger than 7 days is served instead of failing.
- Render the three scores in the sidepanel's TMDB section as icon badges (fresh/rotten tomato, full/spilled popcorn, TMDB logo) with the percentage, vote count in a tooltip, a link to the Rotten Tomatoes page where known (the TMDB page is already reached through the panel's TMDB button, so the TMDB badge is not a second link), and a "Data via MDBList" attribution when MDBList data is shown.
- Make `mdblist.api_key` a sensitive, runtime-overridable setting taking effect immediately, with a card in the Configuration page's integrations tab, an environment variable, and an optional Helm secret.
- Missing data (no key, unknown title, upstream failure, `null` rating sources) degrades silently: the affected badge is omitted and the sidepanel never shows an error for it.

## Capabilities

### New Capabilities
- `media-ratings`: resolving, caching and serving the TMDB user score and the Rotten Tomatoes critic/audience scores for a matched movie or series via a ratings endpoint, including cache freshness rules, degradation when MDBList is unconfigured or failing, and the optional MDBList credential.

### Modified Capabilities
- `m3u-playlist-details-sidepanel`: the sidepanel displays the three rating badges (with icons, links, tooltips and MDBList attribution) for a matched item, and omits them gracefully when unavailable.
- `app-settings`: a new sensitive, immediately-effective overridable field `mdblist.api_key` is added to the settings registry.
- `frontend-app-settings-management`: the Configuration page's integrations tab gains an MDBList card exposing `mdblist.api_key`.

## Impact

- Backend: new `internal/external/mdblist` client; `internal/models` (new `MediaRating`, added to `AutoMigrate` in `internal/database/database.go`); `internal/api` (new handler and route, ratings DTO); `internal/external/tmdb` (map `vote_count` in `MovieDetails`/`TVShowDetails`); `internal/config` and `internal/settings/registry.go` (`mdblist.api_key`, env `MDBLIST_API_KEY`).
- Frontend: `frontend/src/components/MediaOccurrenceDrawer.tsx` (shared by the Playlist and Radarr/Sonarr tabs), a new ratings-badges component and fetch hook/service, new SVG icon assets, `types.ts`, `settingsFieldGroups.ts` and `IntegrationsSection.tsx`, EN/FR locale files.
- Deployment/config: `config.yml.example`, `.env.example`, `docker-compose.yml`, Helm chart (`values.yaml`, `secret.yaml`, `deployment.yaml`/`configmap.yaml`), README/docs.
- External dependency: MDBList (free tier: 1,000 requests/day per account; personal self-hosted use with the operator's own key). No new dependency for users who do not configure a key. No breaking changes.
- Related in-flight work: `refonte-charte-graphique-ui` restyles the UI and may touch the same drawer; the new badges use existing CSS variables to stay compatible.
