# Proposal

## Why

In the Arr-Suite lists, only a title matched in the playlist has artwork: every other movie and series is a flat ink slab, in the row and in its detail panel. The unmatched titles are the ones the user most needs to recognise.

## What Changes

- A movie with no stored poster takes it from the artwork Radarr already returns in its movie list. Radarr serves these from TMDB, so this needs no extra upstream call, no TMDB key and no new image host.
- A series entry gains `tvdb_id`.
- A new endpoint resolves a series poster from its TVDB ID (local database first, then TMDB) and redirects the browser to the TMDB image.
- Series rows with no `poster_path` load their poster from that endpoint, after the list is shown.
- The movie and series detail panels show the same poster as their row.
- The TMDB client enforces its request rate under concurrent requests.
- Without a TMDB key, a series with no stored poster keeps its ink slab.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `radarr-sonarr-monitoring-api`: an unmatched movie may carry a poster; series entries carry `tvdb_id`; a new series poster lookup endpoint.
- `radarr-sonarr-monitoring-view`: series rows load a missing poster after the list; detail panels show the title's poster.

## Impact

- Backend: `internal/external/radarr` (read movie images), `internal/external/tmdb` (find by TVDB ID, concurrent rate limit), `internal/api` (handlers, new route).
- Frontend: `usePosterUrl`, `PosterSlab`, `TitleHero`, `ArrRows`, `RadarrSonarrTab`, `types.ts`.
- External services: up to one new TMDB lookup per series with no stored poster, once per server run. No new image host; API keys stay server-side.
- Docs: `DESIGN.md` (which Arr-Suite titles have artwork), `README.md` (endpoint list).
