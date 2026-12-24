---
name: Stalkerr
description: A self-hosted M3U-to-Radarr/Sonarr dashboard, drawn as Seerr-like rows and cards on cool-grey surfaces with one indigo accent.
colors:
  surface-app: "#111827"
  surface-card: "#1f2937"
  surface-raised: "#374151"
  border: "#374151"
  border-strong: "#4b5563"
  text-main: "#f9fafb"
  text-secondary: "#d1d5db"
  text-muted: "#9ca3af"
  accent: "#6366f1"
  accent-button: "#4f46e5"
  accent-button-deep: "#4338ca"
  accent-text: "#a5b4fc"
  on-accent: "#ffffff"
  focus-ring: "#8b5cf6"
  success-text: "#4ade80"
  progress-text: "#a5b4fc"
  failed-text: "#fca5a5"
  pending-text: "#facc15"
  neutral-text: "#d1d5db"
  badge-ok: "#22c55e"
  badge-pending: "#facc15"
  badge-error: "#dc2626"
  badge-missing: "#4b5563"
  ink-indigo: "#4338ca"
  ink-purple: "#7e22ce"
  ink-teal: "#0f766e"
  ink-pink: "#be185d"
  ink-amber: "#b45309"
  ink-blue: "#1d4ed8"
  on-ink: "#ffffff"
typography:
  title:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.15rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.01em"
  heading:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 700
  body:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 600
  caption:
    fontFamily: "Inter Variable, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
    fontFeature: "tnum"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  xl: "18px"
  pill: "9999px"
spacing:
  rail-width: "232px"
  tab-bar-height: "64px"
  row-min-height: "72px"
  poster-width: "52px"
  gap-sm: "0.4rem"
  gap-md: "1rem"
  panel-padding: "1.25rem"
components:
  button-primary:
    backgroundColor: "{colors.accent-button}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0.6rem 1.25rem"
  button-primary-hover:
    backgroundColor: "{colors.accent-button-deep}"
  button-secondary:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.sm}"
    padding: "0.6rem 1.25rem"
  badge:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.success-text}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "0.3rem 0.75rem"
  filter-chip:
    textColor: "{colors.text-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0.35rem 0.8rem"
  filter-chip-pressed:
    backgroundColor: "{colors.accent-button}"
    textColor: "{colors.on-accent}"
  segmented-option-active:
    backgroundColor: "{colors.accent-button}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.sm}"
    padding: "0.4rem 0.85rem"
  input:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-main}"
    rounded: "{rounded.sm}"
    padding: "0.65rem 1rem"
  row:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-main}"
    height: "{spacing.row-min-height}"
  poster:
    backgroundColor: "{colors.ink-indigo}"
    width: "{spacing.poster-width}"
  panel:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-main}"
    rounded: "{rounded.lg}"
    padding: "{spacing.panel-padding}"
  dialog:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-main}"
    rounded: "{rounded.lg}"
    padding: "2rem"
---

# Design System: Stalkerr

## Overview

**Creative North Star: "The Sticker Wall"**

Stalkerr is a self-hosted bridge between an IPTV playlist and Radarr/Sonarr, read by a household on phones and desktops. The interface follows the Seerr family: cool-grey surfaces, a single indigo accent, soft tinted status chips, and rows or cards that each stand for one title. Dark is the default; a light theme carries the same token names at the same quality level. The audience, jobs and principles live in `PRODUCT.md`; the direction contract is in `.impeccable/surfaces/dashboard.md`. This file records what the stylesheets actually do.

Every title is read through colour and state. A poster slab in one of six card inks gives the title an identity (picked by hashing the title), and a status chip with a dot states what happened to it. Detail opens in a side drawer with a hero in the same ink, so fixing or retrying never leaves the page. Layout reflows on the width of its own container, not the viewport, because the navigation rail eats 232px.

It refuses the grey SaaS dashboard and the mission-control console. Flat fills only: the accent token names ending in `gradient` hold solid colours.

**Key Characteristics:**
- Cool-grey surfaces in three levels (app, card, raised), separated by 1px borders rather than shadows.
- One indigo accent; every other hue is a status or a title ink.
- Poster-slab rows (`.arr-poster[data-ink]`) shared by Playlist, Radarr/Sonarr, Downloads and Errors.
- Status is always a word plus a dot or a shape, never colour alone.
- Container-query reflow at 47rem for lists (53rem for Radarr/Sonarr) and 47rem/56rem for Home.
- Tokens live in `frontend/src/variables.css`; both themes share names, so components never branch on theme.

## Colors

A cool-grey ground with one indigo voice, plus a small family of status hues that only ever appear as soft tinted chips or as solid card badges. Frontmatter lists the dark set (the default and the `:root` fallback); the light set swaps the same names.

### Primary
- **Indigo Accent** (#6366f1 dark, #4f46e5 light; `--primary-accent`): hover borders, caret, active-tab count, focus-adjacent emphasis.
- **Indigo Button** (#4f46e5, hover #4338ca; `--accent-button`): fills of primary buttons, pressed filter chips, active segmented options, progress bars. Text on it is `--on-accent` white.
- **Indigo Text** (#a5b4fc dark, #4338ca light; `--accent-text`): the current rail item and accent text on dark surfaces.
- **Accent Tint** (rgba(99,102,241,0.14) dark, rgba(79,70,229,0.08) light; `--accent-tint`): row and panel hover, current-item fill, expanded-episode fill, input focus halo.
- **Focus Violet** (#8b5cf6 dark, #7c3aed light; `--focus-ring`, `--border-focus`): the 2px focus-visible outline everywhere.

### Neutral
- **App Ground** (#111827 dark, #f3f4f6 light; `--bg-app`): page background.
- **Card Surface** (#1f2937 dark, #ffffff light; `--bg-card`): rail, panels, lists, dialogs, inputs.
- **Raised / Active** (#374151 dark, #e5e7eb light; `--bg-active`, `--bg-raised`): hover on rail items and icon buttons.
- **Border** (#374151 dark, #d1d5db light; `--border-color`) and **Border Strong** (#4b5563 dark, #9ca3af light): every container edge and divider.
- **Text** main #f9fafb / #111827, secondary #d1d5db / #374151, muted #9ca3af / #4b5563 (`--text-main`, `--text-secondary`, `--text-muted`). Muted is for low-emphasis metadata such as day headers.

### Status (soft chips and banners)
Each state has a background, text and border token (`--status-{success,progress,failed,pending,neutral}-{bg,text,border}`). Dark mode uses translucent fills with bright text (success #4ade80, progress #a5b4fc, failed #fca5a5, pending #facc15, neutral #d1d5db); light mode uses opaque pastel fills with deep text (success #15803d, progress #4338ca, failed #b91c1c, pending #854d0e, neutral #374151). Progress deliberately shares the indigo hue.

### Status badges (solid, on cards)
`--badge-{ok,pending,error,missing,active}-{bg,text}`: green #22c55e (ink text #052e16 in dark, #15803d with white text in light), yellow #facc15 with #1c1917, red #dc2626 and grey #4b5563 and indigo #4f46e5 with white. Used by the Playlist `.status-badge[data-kind]` and the rail's error count.

### Card inks
Six fills identical in both themes, always carrying white `--on-ink` text: indigo #4338ca, purple #7e22ce, teal #0f766e, pink #be185d, amber #b45309, blue #1d4ed8 (`--ink-1` to `--ink-6`). Selected by `data-ink` 0 to 5 from a hash of the title; the same ink follows a title from its poster slab to its drawer hero (the title hero shows it only when there is no poster).

### Named Rules
**The One Voice Rule.** Indigo is the only brand hue. Green, yellow, red and grey mean status and nothing else; the six inks mean title identity and nothing else.

**The Token Only Rule.** Components never write a colour literal. They use `var(--…)`; `frontend/src/designTokens.guard.test.ts` fails the suite on any hex, `rgb()` or `hsl()` in `components/**/*.tsx`, nor in any `src/*.css` other than `variables.css` (overlay and scrim values are tokens: `--on-ink-border`, `--on-ink-fill`, `--ink-scrim`, `--table-head-bg`).

**The AA Pair Rule.** Every text and background token pair reaches 4.5:1 in both themes, checked as rendered (translucent fills are composited) by `frontend/scripts/check-contrast.mjs`. A new pair is added to that script in the same change.

## Typography

**Sans:** Inter Variable (bundled woff2, latin and latin-ext, weights 100 to 900), falling back to system sans. No third-party font request is made.
**Mono:** JetBrains Mono, falling back to system monospace, with tabular figures, for times, counts, sizes and references (`.mono`, `.tabular`).

One family at modest sizes with weight doing the hierarchy; the only large type is the sticker title.

### Hierarchy
- **Title** (800, 1.15rem, line-height 1.1, -0.01em): sticker titles on Playlist cards and dialog titles.
- **Heading** (700, 0.95rem to 1.1rem): Home panel headings, rail brand, mobile header title.
- **Body** (400, 0.875rem, 1.5): inputs, table cells, dialog descriptions.
- **Label** (600, 0.82rem to 0.9rem): buttons, filter chips, segmented options, form labels (700 for form labels).
- **Caption** (600, 0.72rem to 0.8rem): chips, list column headers, drawer section titles, timestamps in mono.
- Line length is bounded by the layout, not by a `ch` measure; row titles truncate with ellipsis on wide lists and wrap in narrow ones.

## Layout

Desktop is a 232px navigation rail (`--rail-width`) plus a fluid main column; below 768px the rail is replaced by a 64px bottom tab bar (`--mobile-tab-bar-height`) and a mobile header. Pages are stacks of panels and lists with 1rem gaps.

- **Rows** are grids: a 3.25rem poster slab, a flexible title, then fixed cells (Arr: 8rem, 8.5rem, 14.5rem; Downloads: 9.5rem, 15rem) and a 1rem chevron, 4.5rem minimum height, 1rem column gap.
- **Container-query reflow**: lists, Home, Errors and Logs set `container-type: inline-size`. At or below 47rem (53rem for the Radarr/Sonarr lists, whose fixed state columns need the room) the poster spans two lines, the header row disappears and the chips wrap under the title. Home goes 1 column, 2 columns from 47rem, a 12-column grid (7/5 then 4/4/4) from 56rem.
- **Spacing rhythm** is rem-based and recurs at 0.25, 0.4, 0.5, 0.75, 1, 1.25 and 2rem; panels pad 1.15rem to 1.25rem, dialogs 2rem.
- **Drawers** are fixed to the right edge, `min(440px, 100%)` wide.
- Hover effects are gated by `(hover: hover) and (pointer: fine)`.

## Elevation & Depth

Mostly flat: tonal layering (app, card, raised) plus 1px borders carries structure. Shadows are soft, offset-and-blur, used for floating things only.

**Shadow Vocabulary**
- `--shadow-sm` (0 1px 2px, 0.35 black dark / 0.08 slate light): primary buttons at rest.
- `--shadow-md` (0 6px 16px): buttons on hover, `.card`.
- `--shadow-lg` (0 14px 34px): dialogs, hovered cards.
- `--shadow-drawer` (-8px 0 28px): side drawers.
- Scrim: `--overlay-scrim` (rgba of the app ground, 0.6 dark / 0.35 light).

**The Flat Row Rule.** Rows, panels and chips sit on borders and tint, not shadows. Hover on a row or panel changes background to `--accent-tint` (and a panel's border to the accent); it never lifts.

## Shapes

Gently rounded containers, fully round chips. Radii: 6px (`--radius-sm`) buttons, inputs and segmented options; 10px (`--radius-md`) rail items, segmented well, banners, icon buttons; 14px (`--radius-lg`) panels, lists, dialogs, cards; 18px (`--radius-xl`) reserved. Chips, badges, count pills and progress bars are 9999px. Poster slabs are square-edged inside the clipped list container. Borders are 1px `--border-color`; dashed borders mean an absence (`.badge--hollow`).

## Components

### Buttons
Compact, flat and indigo. **Primary** is `--accent-button` with white text, 6px radius, 0.6rem 1.25rem, 600 at 0.85rem, `--shadow-sm`; hover deepens to `--accent-button-hover` and adds `--shadow-md`; disabled is 50% opacity. **Secondary** is a bordered card-surface button that turns accent-bordered on hover. **Danger** uses the failed status trio. `.btn-compact` (0.25rem 0.6rem, 0.75rem) is the in-row size. Icon buttons are 2.5rem squares with a 1px border.

### Status chips
Soft tinted pills: `.badge` with `.badge-{success,progress,failed,pending,neutral}`, 1px border in the status border token, 0.75rem 600 text. `.badge--dot` adds a 0.45rem leading dot in `currentColor`, reinforcing the text; `.badge--hollow` is a dashed transparent chip for an absence (no playlist match). Inside lists and hero chips they keep sentence case. `.status-dot` (10px) is the compact mobile form and is always paired with text or a label elsewhere.

### Filter chips and segmented controls
**Filter chip** (`.filter-chip`): outlined pill, 0.35rem 0.8rem, `aria-pressed="true"` fills with the indigo button. **Segmented** (`.segmented`, `.segmented-option`): a 3px well in `--tabs-well-bg` with a 10px radius; the active option fills indigo, `data-state="active"`. Used for theme, Playlist display and titles, Suggestions display, and Settings tabs (with a count pill, and a dot for restart-needed).
**Section tabs** (`.suggestions-tabs`, `.suggestions-tab`): where two lists share a page, bare labels with a plain count on a hairline, a 2px `--accent-text` underline on the current one; equal halves on phones. There, the Suggestions header actions become bare 2.75rem icon buttons on the title's line, the view switch a single button showing the view it leads to.

### Poster-slab rows
The signature list. A full-height 3.25rem slab in the title's ink (`.arr-poster[data-ink]`), the title in 600 with a muted secondary line, then chips and a chevron. In Downloads, Suggestions (dismissed titles included), Errors and Arr-Suite the slab carries the TMDB poster (`PosterSlab`), the ink showing when there is none or it fails; in narrow lists its column widens to stay near 2:3 (5rem in Downloads and Errors, 4.5rem in Suggestions, 4.5rem in Arr-Suite at phone width only, its rows being shorter). In Arr-Suite, matched or not, a movie shows its stored poster, else the TMDB one Radarr reports; a series shows its stored poster, else one looked up by TVDB ID after the list, which needs a TMDB key. A ranked suggestion keeps its rank on a `--poster-scrim` strip at the foot of the poster. The whole row is a button with accent-tint hover and a 2px inset focus ring. Header rows are 0.75rem 600 secondary text. Series add a darker right edge (`.is-stacked`). The Playlist table view has neither slab nor artwork: it is the compact view, the Album view shows the posters.

### Panels
Home panels (`.home-panel`): card surface, 1px border, 14px radius, 1.15rem 1.25rem padding, one stretched link covering the panel; hover tints and accent-borders it; focus shows a 2px ring on the panel. Settings are panels of rows.

### Title cards
Playlist Album view: the TMDB poster in a 2:3 card, over the title's ink, which shows alone when there is no poster. Over a poster, the title block sits on a solid `--poster-scrim` and the title is clamped to two lines (five without a poster). Mono meta, an 800 title, a solid `.status-badge` and a progress sliver along the bottom; no processing time. A title that was only processed carries no badge; a series with some episodes downloaded reads "3/10 downloaded". Selected state is a 3px focus outline.
Suggestions Album view (`.suggestion-album-card`): the same card, series stacked, with the TMDB score on a `--poster-scrim` pill at the top left and a sibling "Not interested" button at the top right.

### Drawers and dialogs
Hero drawers (`.dl-drawer-*`, `.title-panel`) slide from the right with `--shadow-drawer`, open on a full-bleed hero in the title's ink, which is the head of the panel (edge to edge, up to the top, square corners, with the panel's title and close button on it in `--on-ink`), then titled sections (`.dl-section`). In Download details the file and all that is known about it share one tinted well (`.dl-file`), split by rules: name, checks, specs, paths. The title hero (`TitleHero`, shared by every drawer that presents a title: title panel, Track Details, Download details, Error diagnostic, Arr-Suite movie and series) holds the whole presentation of the work: the TMDB poster (`.title-panel-poster`, 2:3, 12rem, 7rem below a 36rem hero), the title and summary, then genres, synopsis, ratings and external links. When a Seerr address is set, the external links end with the Seerr logo (`.external-link[data-link="seerr"]`), an icon-only link like TheTVDB (TMDB and IMDb are rating badges) but kept in colour at rest (its mark has no lettering) at 22px, named "Open in Seerr" by its `aria-label` and tooltip. Behind it, the same poster blurred under `--hero-scrim` replaces the ink, so the backdrop always matches the artwork; without a poster the ink block remains. States told in the summary line are solid `.status-badge` chips, never the tinted `.badge`, which is unreadable over a poster. A title the playlist does not hold (Arr-Suite) is presented all the same, from TMDB. They all read work first, then state and actions, then the file; `.title-panel` lists occurrences there, and an occurrence discloses its details in place (`.episode-item`) instead of opening a second drawer. Dialogs share primitives in `dialogs.css`: `.dialog-title`, `.dialog-description`, `.form-field`, `.form-label`, `.field-hint`, `.form-row`, `.dialog-actions` (right-aligned, wrapping), and `.dialog-error`/`-success`/`-warning-banner` built from the status trios. Content is 500px max, 14px radius, 2rem padding over the scrim.

On mobile, going back (edge swipe, system gesture or button) closes the topmost drawer, or the dialog opened over it, before it leaves the page: every new drawer calls `useBackToClose`. A swipe to the right from anywhere inside a drawer does the same, since iOS only reads its own gesture from the screen edge: a drawer's root carries `drawer-content` or `drawer-content--secondary` to get it.

### Inputs
`.custom-input`, `.custom-select`: card surface, 1px border, 6px radius, 0.65rem 1rem, 0.875rem. Focus turns the border indigo and adds a 3px accent-tint halo.

### Navigation
Rail: card surface, right border, items 2.5rem tall with 10px radius; the current page uses accent tint and accent text (600). Count badges use the solid error pair. Below 768px, the same destinations sit in the bottom tab bar (icon over a 0.65rem 600 label, active in `--primary-accent`).

## Do's and Don'ts

### Do:
- **Do** take every colour from a `var(--…)` token in `frontend/src/variables.css`; add new colours to both theme blocks and to `check-contrast.mjs`.
- **Do** keep text on every token pair at or above 4.5:1 in dark and light; run `node scripts/check-contrast.mjs` from `frontend/`.
- **Do** state status in words: a chip with text, plus a dot (`.badge--dot`) or dashed shape; colour reinforces, never carries, the meaning.
- **Do** reuse the shared primitives (`.badge`, `.filter-chip`, `.segmented`, `.arr-poster`, `.dialog-*`, `.form-field`) before writing a new class.
- **Do** reflow with `@container` on the list or page, using 47rem for lists (53rem for Radarr/Sonarr), instead of viewport media queries. The value must stay above 742px, the widest a list gets on phones (767.98px minus gutters and border), so that a list reflows only once as the window grows past the point where the rail takes its width.
- **Do** honour reduced motion: gate hover lifts on `[data-reduce-motion="true"]` and `prefers-reduced-motion`.
- **Do** use `--focus-ring` with a 2px outline for keyboard focus on every interactive element.
- **Do** use Lucide SVG icons for glyphs and keep mono with tabular figures for times, counts and sizes.

### Don't:
- **Don't** use emoji or text glyphs as icons.
- **Don't** add side-stripe borders (a thick coloured `border-left` or `border-right`) as an accent on rows, cards or alerts.
- **Don't** use gradient text, gradient fills or glass and backdrop blur (the one blur is the title hero's poster backdrop); `--accent-gradient` and `--glass-*` are solid aliases kept for names only.
- **Don't** nest a card inside a card; panels contain rows, not panels.
- **Don't** put a colour literal (hex, `rgb()`, `hsl()`) in a component; the guard test fails the suite.
- **Don't** convey status by colour alone, and don't fetch external fonts or scripts; the only external images are TMDB posters (Playlist cards, Downloads, Suggestions, Errors and Arr-Suite rows, drawer, manual association).
- **Don't** introduce a second accent hue or a seventh ink.

**Stacked series cue.** A multi-episode title is drawn as stacked layers: offset, tinted layers mixed from the card ink and `--bg-app` (`.title-card.is-stacked`), or a single `--ink-scrim` offset layer (`.arr-poster.is-stacked`). It is a depiction of a stack, not decoration; keep it to series.
