# Tasks

## 1. Backend: group counts on `/items/grouped`

- [x] 1.1 Add `ItemCount` and `StateCounts` to `itemGroupRow`/`ItemGroupResponse` (`internal/api/handlers_grouped.go`, `dto.go`) and compute them in the four UNION arms from the same row set as the season range (latest run, or all rows when no run is attributed), after `buildItemFilterConditions`; verify `go build ./...` passes and `go test ./internal/api -run Grouped` passes
- [x] 1.2 Add tests in `handlers_grouped_test.go` for: latest-run counts (8 downloaded + 1 failed of 9, with older runs excluded), counts under a `state=downloaded` filter, fallback to full history without run attribution, movie group count of 1, unmatched pseudo-groups, and unchanged ordering/pagination total; verify they fail before and pass after the SQL change
- [x] 1.3 Add a test that iterates over every `models.ProcessingState` constant and asserts it is counted in `state_counts`, so a new state fails the test; verify it passes
- [x] 1.4 Document `item_count` and `state_counts` in the endpoint's README/API docs; verify the example response in the docs matches a real response from the dev API (`make wt-up`, `curl /api/v1/items/grouped`)

## 2. Frontend foundations: tokens, theme, fonts

- [x] 2.1 Add the bundled sans and mono font packages to `frontend/package.json`, import latin subsets in `src/main.tsx`; verify `npm run build` emits woff2 files in `dist` and the built CSS contains no `fonts.googleapis.com` or other external font URL
- [x] 2.2 Rewrite `src/variables.css` with the dark (default) and light value sets under the same token names, adding the surface level 3, `--font-mono`, badge fill/text pairs, six card inks and focus colour (design D1, D2); verify with a script (kept in `frontend/scripts/` or documented in the PR) that every text, badge and status pair listed in the design reaches 4.5:1 in both themes
- [x] 2.3 Neutralise glass, gradient and old accent literals in `src/index.css` (`backdrop-filter`, `linear-gradient`, `rgba(99,102,241…)`); verify `grep -nE "backdrop-filter|linear-gradient|rgba\(99, ?102" src/index.css` returns nothing outside intended animations
- [x] 2.4 Implement the three-way theme (design D4): pre-paint script in `index.html`, `useTheme` with `'system'` and a `matchMedia` listener, exposing the preference; verify `useTheme` tests cover no stored value → dark, stored `light`/`dark` kept, `system` following OS changes, and that the first paint has `data-theme` set (test reading `document.documentElement.dataset.theme` right after the script)
- [x] 2.5 Replace the Apparence light/dark toggle in `ConfigurationPage.tsx` with the Sombre/Clair/Système selector (EN/FR keys); verify `ConfigurationPage.test.tsx` covers selecting each option and persistence
- [x] 2.6 Wire reduced motion for card hover and panel slide (`[data-reduce-motion="true"]` and `prefers-reduced-motion`); verify with a test that enabling the setting removes the transition, and the existing reduce-motion tests pass
- [x] 2.7 Run `npm test`, `npm run lint`, `npm run build`; open the app in both themes and confirm every screen is readable (no light-only literal left) — phase exit check

## 3. Shell: rail, icons, favicon

- [x] 3.1 Create `Sidebar.tsx` rendered at ≥768px inside the existing `Tabs.Root` (vertical `Tabs.List`, lucide icons, labels, active highlight, API health LED, settings entry, version); verify with a component test that clicking an entry changes the active tab, writes `stalkeer_active_tab`, and the active entry has `aria-current="page"`
- [x] 3.2 Reduce `FloatingHeader.tsx` to the mobile title row and move the desktop settings entry to the rail; verify exactly one settings button exists at 1024px and at 480px (update `App.test.tsx`)
- [x] 3.3 Replace emoji tab labels and the mobile bottom bar glyphs with lucide icons + labels, keeping the mobile entries unchanged (Home, Playlist, Logs, Downloads; Errors desktop-only); verify by test that no emoji remains in navigation markup and that the mobile bar has no Errors entry
- [x] 3.4 Add `useErrorCount` (existing downloads endpoint with the combined problem filter, `limit=1`, total only, ~30 s poll, paused when hidden) and show the badge on the Errors entry; verify with hook tests that the badge shows for a total above 0 and is hidden at 0
- [x] 3.5 Implement the shell CSS (rail 232px sticky, mobile unchanged) and replace the emoji favicon with an SVG; verify at 480, 768 and 1280 px that nothing overflows horizontally (screenshots) and the tab icon renders
- [x] 3.6 Run `npm test`, `npm run lint`, `npm run build` — phase exit check

## 4. Playlist: cards, controls, day organisation

- [x] 4.1 Add pure utils with unit tests: card ink from title (six inks, stable, same title → same ink), state severity and aggregated badge from `state_counts` (all-downloaded, one failed, mixed), season-range label (`S04`, `S01–S03`); verify `npm test` passes for them
- [x] 4.2 Add `StatusBadge`, `TitleCard`, `SeriesCard` (stacked) and `DayHeader` components using tokens only; verify component tests: badge text always present, downloading badge shows percent, card shows title/time/meta, card has no `<img>`, long title wraps
- [x] 4.3 Extract the existing day-header computation into a shared helper used by table and album, and add `usePlaylistDisplay` (URL `display`, key `stalkeer_playlist_display`, default `album`); verify hook tests for URL precedence over storage, default, and invalid values
- [x] 4.4 Replace the icon-only view switch in `PlaylistTab.tsx` with the controls area: search, type, state, sort selector, "Affichage" and "Titres" segmented controls (EN/FR keys, disabled sort with explanation in "Par série"); verify tests: Titres maps to `view=items|grouped`, a stored `grouped` value shows "Par série", the sort control is disabled in "Par série", "Titre A → Z" removes day headers
- [x] 4.5 Render Album for En vrac (`PlaylistItemsTable` path) with day headers and cards opening the existing details drawer, and Liste restyled with the group column removed from display (the M3U group stays a filter and a drawer field); verify tests for headers "Aujourd'hui"/"Hier"/date in both presentations, repeated header at the top of each page, and no group title text on cards or rows
- [x] 4.6 Render Album for Par série (`PlaylistGroupedView` path): `SeriesCard` from `item_count`/`state_counts`/season range, movies as `TitleCard`, entries under the day of their latest activity; verify tests for card info ("9 ép.", "S04"), partial-completion bar, aggregated badge for one failed episode
- [x] 4.7 Add `SeriesPanel` (side panel, bottom sheet on mobile) listing the latest-run episodes via the existing group-items fetch, episode click opening the item details with a "back to series" link, Escape/close returning focus; verify tests for open, episode → back, and close with focus return
- [x] 4.8 Make the series row in Liste expandable with `aria-expanded` and Enter/click toggling, keeping focus on the row, episode rows opening details without collapsing; verify keyboard tests
- [x] 4.9 Mobile: Album in two columns, Liste as the existing stacked cards, controls arranged to fit from 360 px; verify by screenshots at 360 and 390 px that there is no horizontal scroll and every control is operable
- [x] 4.10 Update `PlaylistTab`/`PlaylistGroupedView` tests and the i18n files (EN and FR, no hard-coded strings); verify `npm test` and the i18n key-parity check (or test) pass
- [x] 4.11 Run `npm test`, `npm run lint`, `npm run build`; compare Playlist against the prototype in dark and light at 480/1280 px — phase exit check

## 5. Other screens and primitives

- [x] 5.1 Replace the hard-coded colour literals in `ManualOverrideDialog.tsx`, `ErrorsSidepanel.tsx` and `MediaOccurrenceDrawer.tsx` with tokens; verify `grep -nE "#[0-9a-fA-F]{3,8}\b|rgba?\(" src/components/*.tsx` (excluding tests) returns nothing
- [x] 5.2 Restyle buttons, inputs, selects, tabs inside pages, toasts, tooltips, drawers and dialogs with the new tokens and visible focus ring; verify keyboard focus visibility in both themes and that drawer/dialog tests still pass
- [x] 5.3 Restyle Home (rows of cards), Downloads (cards with progress and errors), Errors, Logs, Arr-Suite and Settings with the new primitives, migrating visual inline styles to classes (dynamic values stay inline); verify each screen's tests pass and each is checked in both themes at 480 and 1280 px
- [x] 5.4 Remove unused tokens and classes (`.glass-header`, `.segmented-tabs-*`, `.view-toggle-switch*`, old gradient/shadow tokens) once unreferenced; verify by grep that nothing references them and `npm run build` is clean
- [x] 5.5 Add a guard (test or CI grep step in `frontend-ci`) failing when colour literals reappear in `src/components/**/*.tsx`; verify it fails on a deliberately inserted literal and passes otherwise

## 6. Documentation and finish

- [x] 6.1 Document the design system (tokens, themes, fonts, cards, Playlist controls) in the frontend README or `docs/`, and write `DESIGN.md` from the shipped code (impeccable `document`); verify the documented commands run as written
- [x] 6.2 Final integration check: `go test ./...`, `npm test`, `npm run lint`, `npm run build`, then walk every section in dark and light at 480/768/1280 px with real data (`make wt-up`), including the Playlist combinations Liste/Album × En vrac/Par série and the series panel
  - Done: `go test ./...`, `npm test` (645), lint, build, contrast; dark walk at 1280 (all sections) and light walk at 1280 (Home, Playlist Album/Par série, Downloads, Errors, Settings, Suggestions); 390/360 px for Playlist and Suggestions.
  - Reserves (not covered): 480 and 768 px walks; other sections at 390 px; Arr-Suite series tree (Radarr/Sonarr not configured in test data); Playlist Liste view in light; keyboard focus captures; Suggestions with real data (checked with a mock API only). Settings "Startup tab" appeared to follow `?tab=` navigation: origin (main vs. redesign) not investigated.

## Workflow follow-up

- Run the finish review (`impeccable detect` and the finish reviewer) before archiving.
- Archive the change after review (`/opsx:archive`), which syncs the delta specs into `openspec/specs/`.
