# Design

## Context

See `proposal.md` for motivation and `specs/` for requirements. Observed state:

- `frontend/src/variables.css` (125 lines) holds light tokens in `:root` and dark overrides in `[data-theme="dark"]`; `index.css` (1612 lines) styles everything by class (`.glass-header`, `.segmented-tabs-*`, `.mobile-list-card`, `.view-toggle-switch`, …). Many inline `style={{…}}` already use `var(--token)`; a few hard-coded colours live in `ManualOverrideDialog`, `ErrorsSidepanel` and `MediaOccurrenceDrawer`.
- `useTheme` stores `stalkeer_theme` (`'light'|'dark'`), defaults to light and sets `data-theme="dark"` only for dark. `useReduceMotion` sets `data-reduce-motion` on `<html>`.
- `PlaylistTab` receives `playlistView: 'items' | 'grouped'` (hook `usePlaylistView`, URL param `view`, storage key `stalkeer_playlist_view`) and renders `PlaylistItemsTable` or `PlaylistGroupedView`. Day headers, mobile stacked cards and the grouped expansion (`api.getGroupItems`, scoped by `latest_processing_log_id`) already exist.
- `GET /api/v1/items/grouped` (`internal/api/handlers_grouped.go`) is a `UNION ALL` of four arms (movies, tvshows, unmatched movies/tvshows) aggregating `processed_lines`; item state is a stored `state` column. It returns no per-group count or state.
- Mobile tab bar: Home, Playlist, Logs, Downloads; Errors is desktop-only (`downloads-errors-view`).
- Validated references: prototype `.impeccable/prototype/index.html` (real data snapshot, both themes, all Playlist combinations), frames `.impeccable/frames/seerr.html` and `themes.html`, brief `.impeccable/surfaces/dashboard.md`. The prototype is a visual and behavioural reference, not code to copy: it is standalone, French only and not componentised.

## Goals / Non-Goals

**Goals:**
- Deliver the validated look through tokens first, so the whole app visibly changes early and stays usable after every phase.
- Make Playlist three independent axes (day organisation, Affichage, Titres) with one data path per Titres mode.
- Keep behaviours, URL/storage compatibility and tests; EN/FR strings only through i18n.

**Non-Goals:**
- No new product feature beyond the Playlist controls; no change to filters, pagination or sort semantics.
- No posters on cards and no new image fetching. (The existing TMDB poster in `MediaOccurrenceDrawer`/`ManualOverrideDialog` is untouched by this change.)
- No CSS framework or CSS-in-JS; plain CSS custom properties stay.
- No change to which sections exist on mobile.

## Decisions

### D1. Tokens first, keep existing token names
Keep the current token names (`--bg-app`, `--bg-card`, `--text-main`, `--primary-accent`, `--status-*`, …) and change their values; add only what is missing (surface level 3, `--font-mono`, badge fill/text pairs, six card inks, focus colour). Rationale: existing `var(--token)` usages and `index.css` re-theme for free. Alternative: a new semantic naming scheme — rejected, large churn for no behavioural gain.

### D2. Palette (verified AA in the prototype's contrast table)
Dark (default): background `#111827`, surface `#1F2937`, raised/border `#374151`, text `#F9FAFB`, muted `#9CA3AF`, accent `#6366F1`, button `#4F46E5`, accent text `#A5B4FC`, focus `#8B5CF6`; badges ok `#22C55E`/`#052E16`, pending `#FACC15`/`#1C1917`, error `#DC2626`/white, missing `#4B5563`/white; status text `#4ADE80`, `#F87171`, `#FACC15`; empty-slot border `#6B7280`.
Light: background `#F3F4F6`, surface `#FFFFFF`, raised `#E5E7EB`, border `#D1D5DB`, text `#111827`, muted `#4B5563`, accent `#4F46E5`, accent text `#4338CA`, focus `#7C3AED`; ok `#15803D`/white; status text `#15803D`, `#B91C1C`, `#A16207`.
Card inks, identical in both themes, white text: `#4338CA`, `#7E22CE`, `#0F766E`, `#BE185D`, `#B45309`, `#1D4ED8` (5.0–7.9:1). The colours are close to, not copied from, Seerr's; they are plain Tailwind-scale values with no Seerr asset or code. Implementation re-runs the contrast script (task 1.2) rather than trusting this list.

### D3. Typography: bundled `@fontsource` packages
One variable or 400/500/600/700 sans in the Inter family and one mono face, imported in `main.tsx` (latin and latin-ext only), emitted by Vite as woff2, so no CDN. Final family names are chosen at implementation with `impeccable font-fetch`; the constraint is "bundled, tabular numerals, no third-party request", not a specific family. Alternative: system fonts only — rejected, results differ across the household's devices.

### D4. Theme: three-way preference, applied before paint
Stored value `stalkeer_theme` stays `'light'|'dark'` and gains `'system'`. A small inline script in `index.html` resolves it (`prefers-color-scheme` for `system`, dark when absent) and sets `data-theme` on `<html>` explicitly to `dark` or `light`; `data-theme` is therefore always present. `useTheme` mirrors the script's resolution, listens to `matchMedia` while `system`, and exposes the preference (not just the resolved theme) so the selector can show "Système". Existing stored `'light'`/`'dark'` keep their meaning. Both theme scopes define the same variables so no component needs theme branches.

### D5. Playlist state model: two new axes, one compatible one
- **Titres** reuses `usePlaylistView` unchanged in meaning: URL param `view=items|grouped`, key `stalkeer_playlist_view`. Only the labels change (En vrac / Par série).
- **Affichage** is a second hook `usePlaylistDisplay` with its own `useURLState` instance (as `usePlaylistView` is isolated from `usePlaylist`): URL param `display=list|album`, key `stalkeer_playlist_display`, default `album`.
- Sort (`playlistSort`/`playlistOrder`) stays in `usePlaylist`. The sort selector is a thin control over the existing sort state: "Derniers traités" = `created_at desc`, "Titre A → Z" = `tvg_name asc`; the Liste table keeps its sortable column headers. In "Par série" the sort control is disabled (endpoint ignores `sort`).
- Rationale for `album` as default: it is the validated identity; users who prefer rows switch once and it persists. Mobile Liste remains the existing stacked cards.

### D6. Components: shared presentational layer, two containers
- `TitleCard` (movie/episode), `SeriesCard` (stacked), `StatusBadge`, `DayHeader`, `SeriesPanel` and a presentational `ProcessedList`/`ProcessedAlbum` take already-shaped view models.
- `PlaylistItemsTable` and `PlaylistGroupedView` keep their data fetching and pagination; they pick Liste or Album rendering from the display preference. The day-header computation (already specified and implemented for tables) moves to a shared helper used by both presentations and by both Titres modes.
- Card ink = hash of the title modulo six, so all episodes of a series share one ink. The hash is a pure util with a unit test.
- Album series card and panel use the grouped endpoint data (D7); the panel's episode list reuses the existing latest-run fetch (`api.getGroupItems`), and an episode click opens the existing details drawer.

### D7. Backend: additive aggregates on `/items/grouped`
Add `item_count` and `state_counts` to `ItemGroupResponse` and compute them in each UNION arm from the same row set as the season range (rows of the latest run, or all rows when `group_latest_log_id IS NULL`), after `buildItemFilterConditions`. `state_counts` is a map of state → count, produced in SQL as one `SUM(CASE WHEN state = '…' THEN 1 ELSE 0 END)` per state (the seven states of `models.ProcessingState`: processed, pending, downloading, organizing, downloaded, failed, cancelled) and assembled into the map in Go, omitting zeros; this stays portable across PostgreSQL and the SQLite used in tests, as the arms already are. Alternatives: N requests from the client (rejected: 10–100 extra requests per page); a separate aggregate endpoint (rejected: second round trip and duplicated filter logic). No migration, no index change expected (the arms already scan the filtered rows).

### D8. Series aggregate badge on the client
Badge = most severe state present, with its count (`failed` > `downloading`/`organizing` > `pending` > `processed` > `cancelled` > `downloaded`), reusing the existing `utils/pipelineState.ts` labels; all-downloaded reads "Récupérée". Severity order lives in one util shared with the table and tested. The downloaded share bar on the card is `state_counts.downloaded / item_count`, shown only when below 1.

### D9. Shell: rail as a new component, same tab state
A `Sidebar` component rendered at ≥768px inside the existing `Tabs.Root`, so `activeTab`, URL sync and `stalkeer_active_tab` are untouched; vertical `Tabs.List` keeps roving tabindex. `FloatingHeader` is reduced to the mobile title row. The error badge needs a count while the Errors tab is not mounted: a small `useErrorCount` hook (existing downloads endpoint, combined problem filter, `limit=1`, total only, ~30 s poll, paused when the document is hidden); if the endpoint cannot return a usable total with `limit=1`, fall back to its existing total field. Mobile bar entries are unchanged (the prototype's Errors-in-tab-bar and Arr entries were illustrative only).

### D10. Motion
Card hover lift and panel slide are plain CSS transitions disabled by `[data-reduce-motion="true"]` and `@media (prefers-reduced-motion: reduce)`.

### D11. i18n
Every new string (Affichage, Liste, Album, Titres, En vrac, Par série, sort labels, badge labels, day headers, series panel) goes through the existing `playlist`/common namespaces in EN and FR. Day labels reuse the existing "Today"/"Yesterday" keys.

### D12. Inline-style migration strategy
Tokens first (re-themes existing inline `var(--token)` styles), then primitives, then screens. Only visual inline styles (colour, radius, border, typography) move to classes; dynamic, props-driven values stay inline. The three files with hard-coded colours go first.

## Risks / Trade-offs

- [Large `index.css` rewrite regresses screens not in the frames (Arr-Suite, Logs, Settings)] → Phase 4 walks each screen in both themes at 480/768/1280 px; tests run after every phase.
- [Existing tests assert on the old header, tabs, emoji and view toggle] → Update them in the phase that changes the markup, not at the end.
- [Series count/state fields differ from what the expansion list shows if filters change between requests] → Both use the same filters on the same refresh; the panel always re-fetches on open.
- [Default `album` surprises users used to the table] → Persisted choice, one click, settable in Préférences; revisit the default after use.
- [Typographic cards carry less information than a poster] → Deliberate (no external requests); badge, time, episode label and resolution compensate.
- [Single-card days leave a lot of empty space in Album] → Accepted; day headers carry the structure.
- [`state_counts` shape drifts from the stored states] → Test iterates over the model's state constants so a new state fails the test.

## Migration Plan

1. Backend field addition first (backward compatible, deployable alone).
2. Frontend phases land in order, each green on `npm test`, lint and build; the app stays usable after each.
3. Rollback: revert the frontend commits; the extra API fields are ignored by older clients.
4. Stored preferences carry over (`stalkeer_theme`, `stalkeer_playlist_view`, `stalkeer_active_tab`); the new keys have defaults.

## Open Questions

- Final font family names (D3) and whether to keep the Radix `Tabs` rail icon set as is. Neither changes specs or tasks.
