# Proposal

## Why

The dashboard has no identity of its own (generic indigo/violet SaaS look, glass header, emoji icons) and its Playlist page offers only a dense table plus an icon-only "Items / Films & Séries" toggle. The household uses it mostly on a phone to see what was just processed, what is downloading and what failed. An earlier redesign direction ("mission control", change `refonte-charte-graphique-ui`) was explored and then rejected in favour of a Seerr-like wall of title cards. The new direction was validated on 2026-12-20 through frames and a real-data prototype (`.impeccable/prototype/index.html`, brief in `.impeccable/surfaces/dashboard.md`).

## What Changes

- **Visual identity "Album de vignettes"** replaces the "mission control" direction: Seerr-like palette (indigo accent on cool grey), typographic title cards with status badges, bundled fonts, vector icons. The earlier change `refonte-charte-graphique-ui` (never started, 0 of 29 tasks) was deleted.
- **Themes**: dark and light are first-class and share the same token names; the selector offers **Sombre / Clair / Système**, the choice is applied before first paint (no flash). Contrast is AA for text and status pairs in both themes.
- **Playlist organisation**, three independent axes:
  - **Tri / regroupement par jour de traitement** (already specified, now shown in both presentations): "Aujourd'hui" / "Hier" / full date headers when sorted by processing date. The M3U `group_title` is never used to lay out the page (it stays a filter and a field in the detail panel).
  - **Affichage: Liste | Album** (new): dense rows, or a grid of title cards.
  - **Titres: En vrac | Par série** (replaces the icon-only Items/Grouped toggle): every episode as its own entry, or one entry per series that gathers its processed episodes. "Par série" keeps the locked "most recent activity" ordering of the grouped listing.
- **Album presentation of a series**: stacked card with episode count, season range and aggregated state badge; clicking it opens a side panel listing the series' episodes of its latest run; clicking an episode opens the usual item details.
- **Desktop shell**: left rail with icons and error-count badge; the mobile bottom tab bar below 768px keeps its current set of entries.
- **Poster policy**: cards never fetch posters (no external image requests); typographic cards only.
- **One additive API change**: `GET /api/v1/items/grouped` also returns, for each group, the number of items and the count per state of the same items its season range is computed from (latest run, or full history when no run is attributed). Existing fields and ordering are unchanged. Needed by the series card (episode count, aggregated state badge, downloaded share) without one request per series.
- Behaviours and existing tests are kept (tests asserting on old markup are updated).

## Capabilities

### New Capabilities
- `frontend-design-system`: the visual language of the dashboard: tokens for dark and light themes (Seerr-like palette), bundled typography, title cards, status badges, vector icons, contrast and focus rules.
- `playlist-display-modes`: how the Playlist page presents processed titles: the Affichage (Liste/Album) and Titres (En vrac/Par série) controls, their combinations and incompatibilities, series cards and the series panel, persistence of the choices, mobile behaviour.

### Modified Capabilities
- `playlist-grouped-media-view`: the "Grouped Media Sub-Tab" requirement changes (the icon-only switch is replaced by the "Titres" control, En vrac / Par série, that applies to both presentations); a requirement is added for the per-group item count and state counts.
- `frontend-configuration-page`: "Theme Toggle" gains the Système option, pre-paint application and a dark default; "Default Playlist Page Size and View Preferences" covers the two new preferences (Affichage, Titres).
- `frontend-responsive-layout`: "Mobile Breakpoint" (desktop navigation is now a rail, not segmented pills) and "Compact Playlist Selector Row on Mobile" (the controls are now search, type, state, sort, Affichage and Titres, compacted for mobile) change; "Desktop Sidebar Navigation" is added.

## Impact

- **Code (frontend)**: `frontend/src/variables.css`, `frontend/src/index.css` (1612 lines), `frontend/index.html` (theme bootstrap, favicon), `frontend/src/App.tsx`, `FloatingHeader.tsx` (replaced by a rail on desktop), `hooks/useTheme.ts`, `hooks/usePlaylistView.ts`, `PlaylistTab.tsx`, `PlaylistItemsTable.tsx`, `PlaylistGroupedView.tsx` (plus new card/album components), `ConfigurationPage.tsx`, and the drawers/dialogs that hold hard-coded colours (`ManualOverrideDialog`, `ErrorsSidepanel`, `MediaOccurrenceDrawer`). Existing tests asserting on the old header, tabs, view toggle or emojis are updated.
- **Dependencies**: self-hosted font packages (see design D3); `lucide-react` is already installed.
- **Backend (small, additive)**: `internal/api/handlers_grouped.go` (aggregates in the four UNION arms), `internal/api/dto.go` (`ItemGroupResponse`), `internal/api/handlers_grouped_test.go`; README/API docs for the endpoint. No migration, no schema change. `GET /api/v1/items` is used as it is.
- **APIs**: `GET /api/v1/items/grouped` gains two response fields (backward compatible).
- **Specs**: two new capabilities and three modified ones. `frontend-design-system` is new in this change only (the deleted change's version never reached `openspec/specs/`).
- **Coordination**: `fix-pwa-expired-auth-recovery` is in flight (9/10) and is unrelated to the UI skin; no conflict expected.
- **Users**: users with a stored theme keep it; users with none see the dark theme (previously light).
