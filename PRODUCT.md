# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A household or small group of friends sharing a self-hosted media setup (Radarr, Sonarr, Jellyfin) fed by an IPTV/M3U provider. One person typically installs and runs Stalkerr; others use the dashboard with varying technical comfort. The dashboard is reached on desktop and, installed as a PWA, on phones, usually behind a reverse proxy that handles authentication.

Primary job: **explore playlists and media**, i.e. browse the movies and series coming from the M3U source, filter them, see occurrences and TMDB metadata, and understand what is already in Radarr/Sonarr and what is missing. Supporting jobs (not yet ranked by the user): follow downloads, catch and fix errors, configure integrations.

## Product Purpose

Stalkerr bridges an IPTV/M3U playlist to Radarr/Sonarr. It parses and archives playlists, enriches items with TMDB/TVDB metadata, identifies what Radarr/Sonarr are still missing, and downloads it directly from the M3U source over HTTP (no torrents). The web dashboard exposes that pipeline: playlists, downloads, Radarr/Sonarr reconciliation, a dedicated errors tab, processing logs and settings. Success: the household finds and understands their media without touching the CLI or database, and failures surface clearly instead of silently.

## Positioning

An M3U-to-Radarr/Sonarr bridge that downloads straight from the IPTV source rather than via torrents or indexers, with automatic path reconciliation against Radarr/Sonarr root folders and quality/language tagging of downloaded filenames.

## Operating Context

- Backend: Go (CLI + REST API + scheduler) with PostgreSQL; frontend: React 19, Vite, Radix UI primitives, lucide-react icons, i18next.
- Deployed via docker-compose (frontend served by nginx, `/api/v1` proxied to the server) or a Helm chart; scheduled work runs as one-shot jobs / CronJobs.
- Integrates with Radarr, Sonarr, Jellyfin (library rescan), TMDB, TVDB, Prometheus.
- Dashboard sections: Home, Playlist (flat and grouped views), Radarr/Sonarr, Downloads, Errors, Logs, Settings.
- Layout contract: bottom tab bar below 768px, richer navigation at and above 768px.
- Specs and changes are tracked with OpenSpec under `openspec/`.

## Capabilities and Constraints

- Bilingual UI: English and French via i18next (`frontend/src/locales/{en,fr}`); no hard-coded UI strings.
- PWA, mobile-first: must remain fully usable on phones, and recover from expired proxy auth sessions.
- Zero CDN / fully self-hosted: fonts, scripts and assets are bundled; no external requests from the dashboard (homelab, no cloud dependency).
- Light and dark themes exist behind a theme toggle; a "reduce animations" setting exists and must be honored.
- Backend/API changes are out of scope for UI work.

## Brand Commitments

- Name: Stalkerr (some repo paths and identifiers still use "stalkeer").
- Logo: `media/logo/stalkerr.svg` and `media/logo/stalkerr-black.svg`.
- UI identity: "Album de vignettes", chosen on 2026-12-20, replaces the earlier "mission control" direction that had been planned in the OpenSpec change `refonte-charte-graphique-ui` (never started, deleted). The current plan is the OpenSpec change `refonte-ui-cartes-seerr`. Title cards are TMDB posters with status badges (an ink sticker when there is no poster), laid out as a Seerr-like wall (search on top, Liste or Album presentation). Palette close to Seerr: indigo accent on cool grey, dark default plus a light theme at the same level (Sombre / Clair / Système, no flash), AA contrast. Playlist is organised by processing day (Aujourd'hui / Hier / date), never by M3U group; titles can be shown en vrac (every episode) or par série. Posters are fetched from TMDB on Playlist cards only (decided 2026-12-22); rows and suggestions stay image-free. The visual system itself belongs in DESIGN.md; the direction contract is in `.impeccable/surfaces/dashboard.md`.

## Evidence on Hand

- Real product docs: `README.md`, `docs/ARCHITECTURE.md`, `docs/*.md`.
- Existing React dashboard with ~60 components and tests in `frontend/src`.
- Redrawn architecture overview diagram at `docs/images/stalkerr-overview.png`.
- No user testimonials, usage metrics or analytics are on hand; do not fabricate any.

## Product Principles

1. **Findability first.** Browsing and understanding the library is the daily job; navigation, filters and metadata must make a given movie or series easy to locate and read.
2. **Failures are visible.** Errors, stalled downloads and path mismatches surface where the user already is, with a clear next action.
3. **Usable by non-experts in the household.** Labels and states are plain-language in both English and French; technical detail (paths, sizes, hashes) is available but not the first thing seen.
4. **Self-hosted and independent.** No external dependencies at runtime, no telemetry, nothing that assumes the cloud.
5. **Phone and desktop are equal citizens.** Every core flow works on the PWA, not just on a wide screen.

## Accessibility & Inclusion

No formal standard stated. Existing commitments: a reduce-animations setting, bilingual EN/FR, and theme choice (light/dark). Contrast and keyboard access for Radix-based controls should be treated as baseline expectations; a target level (e.g. WCAG AA) is an open decision.
