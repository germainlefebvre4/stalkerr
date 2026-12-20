# Proposal

## Why

Stalkeer ingests M3U playlists into tens of thousands of matched titles (on the live instance: about 11,000 movies and 4,900 TV shows with at least one `processed` line), but nothing helps the user decide *what is worth downloading*. The only place a rating appears today is the details sidepanel of one item at a time, so the user has to open titles blindly. A page that surfaces well-rated, not-yet-downloaded titles, with the freshly processed ones highlighted, turns the catalogue into a list of suggestions.

## What Changes

- Add a **Suggestions** page (a new top-level tab, additional to the existing ones) listing movies and/or TV shows (user-selectable: movies, series, or both) taken from processed playlist items, ranked by a weighted TMDB rating.
- Highlight a **"Recently processed"** zone above the main list: titles that received a `processed` line in the last 7 days, ranked the same way.
- Rank with a **Bayesian weighted rating** so a high score backed by few votes does not outrank an established title. There is no minimum vote threshold; the prior mean and weight are computed from the catalogue itself at query time.
- Suggest only titles that still have a `processed` line **and** have no line in a "possessed" state (`pending`, `downloading`, `organizing`, `downloaded`), so already owned titles are never proposed. Titles are de-duplicated by TMDB id (a movie has several lines, a series has one per episode).
- Add `GET /api/v1/suggestions`: server-side ranking and pagination, returning one representative item per title in the existing playlist item shape, plus a score-coverage indicator.
- **Bound the "Best rated" list**: the API and the page expose only the best N titles (default 100, configurable with `suggestions.max_results`) instead of the roughly 16,000 eligible ones. The cap applies after ranking and after the library exclusion below, so the list stays full.
- **Correlate with Radarr and Sonarr**: a title already present in the Radarr library (movies, matched by TMDB id) or the Sonarr library (series, matched by TVDB id, or TMDB id when Sonarr provides it) is never suggested, whether or not it is monitored or downloaded. The libraries are read through a short-lived in-memory snapshot. When a configured service cannot be read, the list is still served without that exclusion and the response and the page say so.
- Clicking a card opens the **existing** details sidepanel (which already offers force-download); no new download action is introduced.
- Store TMDB scores ahead of time: add a **bounded, prioritized TMDB-only ratings backfill** at the end of `stalkeer process`, writing to the existing `media_ratings` cache so the page and the sidepanel always show the same number. Recent candidates are scored first, then the rest of the backlog (about 16,000 titles on the live instance, resolved over several nightly runs).
- Extend the ratings service with a TMDB-only refresh path (no MDBList call) used by the backfill.

Out of scope for this version: Rotten Tomatoes / MDBList scores, textual reviews or comments, posters or artwork, any direct download action on the card, persisting backfill statistics on `processing_logs`, removing already-possessed titles through any setting, skipping Radarr/Sonarr titles in the ratings backfill (they stay scored so the coverage hint matches the backfill), and **renewing or rotating the Best rated list so it does not keep showing the same titles**, which will be studied separately once the bounded list and the library exclusion are in place.

## Capabilities

### New Capabilities
- `media-suggestions-api`: the suggestions listing endpoint: eligibility (processed, matched, not possessed), de-duplication by TMDB id, type filter, Bayesian weighted ranking, the recent zone, the bounded result size, the Radarr/Sonarr library exclusion with its status report, pagination and score coverage.
- `tmdb-ratings-backfill`: the bounded, prioritized, TMDB-only scoring of candidate titles during `stalkeer process`, including its per-run cap, time budget, ordering and failure tolerance.
- `frontend-suggestions-page`: the Suggestions tab: type selector, "Recently processed" zone, ranked list with pagination within the bounded size, score-coverage hint, library-unavailable notice, card content without poster, opening the existing details sidepanel, mobile behavior and i18n.

### Modified Capabilities
- `media-ratings`: add a TMDB-only batch refresh capability that writes the same `media_ratings` rows as the lazy per-item path, never calls MDBList, and does not change the existing lazy-loading, freshness and MDBList requirements.

## Impact

- **Backend (Go)**: new package or file for the suggestions query and handler in `internal/api`; route registered next to the other `/api/v1` groups; `internal/ratings` gains a TMDB-only refresh method extracted from the existing TMDB part; `internal/processor` calls a new ratings backfill step after the metadata backfill, gated by `SkipTMDB` and the TMDB client being available; new configuration for the per-run cap and time budget and for the maximum number of suggestions; a small snapshot of the Radarr and Sonarr libraries in `internal/api` built with the existing `radarr` and `sonarr` clients; the Sonarr client gains the optional `tmdbId` field of its series.
- **Database**: no schema change beyond the already-introduced `media_ratings` table. The live instance predates that table, so deploying this change also deploys its migration.
- **Frontend (React)**: new `SuggestionsTab` and hook, a new entry in `VALID_TABS` and in the tab/nav labels of `App.tsx`, new `suggestions` i18n namespace in `en` and `fr`, API client function and types. The mobile bottom bar goes from 5 to 6 entries.
- **Coordination**: the in-flight change `refonte-charte-graphique-ui` redesigns the shell and navigation and also touches `App.tsx`. The new tab and page are built with CSS tokens and classes only (no inline styles) so whichever change lands second resolves a small merge in `App.tsx`. `frontend-responsive-layout` is intentionally not modified here: its mobile-tab requirement already covers "any other tab not marked desktop-only".
- **Docs**: `docs/RATINGS.md` states that scores are never fetched during `stalkeer process`; it needs a note that TMDB scores are now pre-fetched in bulk while MDBList remains lazy and per-item.
- **External services**: read-only `GET` requests to the configured Radarr (`/api/v3/movie`) and Sonarr (`/api/v3/series`) libraries, at most once per service every 10 minutes. Additional TMDB `details` calls (about one per candidate title, once, then refreshed rarely), throttled by the existing 4 req/s client limiter. No new credential.
