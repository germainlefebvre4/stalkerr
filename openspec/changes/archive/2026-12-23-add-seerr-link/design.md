# Design

## Context

See proposal.md for motivation. What shapes the approach:

- `TitleHero.tsx` is the header of every panel that presents a title. Its foot already shows the ratings and the TMDB, IMDb and TheTVDB links, built in the browser from `item.movie` or `item.tvshow`.
- The frontend has no access to a setting outside the Configuration page. `GET /api/v1/settings` returns all fields, and resolving each field's origin costs one database query per field.
- Settings are a hand-written registry (`internal/settings/registry.go`); a new field appears in the API without new handlers.
- The household uses the dashboard installed on an iOS home screen (see `openspec/changes/fix-pwa-expired-auth-recovery`).
- Seerr 3.5.2 is the latest release at the time of writing; its web pages are `/movie/{tmdbId}` and `/tv/{tmdbId}`. This was read from the layout of its sources, not from a running instance.

## Goals / Non-Goals

**Goals:**
- One integration point for all panels.
- A panel that never waits for, or fails because of, the Seerr setting.
- A setting name that leaves room for a server-side Seerr address and key later.

**Non-Goals:**
- Any server-side call to Seerr, connectivity test or API key.
- Forcing a particular browser, or opening the installed Seerr app.

## Decisions

### 1. The link lives in `TitleHero`
It is added to the foot of the header, so no panel is edited one by one.
*Alternative:* per screen, in the order Playlist, Suggestions, Radarr/Sonarr. Rejected: more code for less coverage.

### 2. The frontend builds the URL
The page address is `base + /movie|tv/ + tmdb_id`, from data the hero already holds.
*Alternative:* the API returns a `seerr_url` on each item. Rejected: it touches several responses, and Radarr/Sonarr titles outside the playlist have their own shape.

### 3. The address is validated where it is used
The value ends up in an `href`, so it is parsed and accepted only with the `http:` or `https:` protocol; trailing slashes, query and fragment are dropped, a sub-path is kept. Checking in the browser covers values from the file, the environment and the interface alike.
*Alternative:* reject bad values when saved. Rejected for now: no field has format validation in the registry, and it would not cover file or environment values. The card's description states the expected format.

### 4. Read through the settings API, once per page load
A small hook reads `seerr.external_url` from `GET /api/v1/settings` the first time a hero with a TMDB id is shown, and keeps the result for the life of the page. Saving or clearing the field from the Configuration page drops the kept value. A failed read is not kept, and means "no link". The request is started inside a promise chain, as `useRatings` does, so a failure can never throw into the panel.
*Alternatives:* fetch on every panel opening, rejected because of the per-field queries behind the endpoint; a dedicated endpoint, rejected as needless for one string.
A change made from another device is seen at the next load of the dashboard.

### 5. A plain link
`<a target="_blank" rel="noopener noreferrer">`, like the IMDb and TheTVDB links.
*Alternatives:* the `x-safari-https:` scheme on iOS (undocumented, targets Safari and not the default browser) and `intent:` URLs on Android (platform-specific). Both rejected for this change; revisit if the in-app view proves uncomfortable on the household's phone.

### 6. The Seerr logo, among the external links
The action is icon-only, in `ExternalLinks` beside IMDb and TheTVDB, with the same style, tooltip and touch target, except that it keeps its colour at rest: a mark without lettering is unreadable in grey. Its name "Open in Seerr" is carried by `aria-label` and the tooltip. The logo is `public/os_icon.svg` of `seerr-team/seerr`.
*Alternative:* a labelled button. Shipped first, then rejected by the user in favour of the logo.

### 7. Setting `seerr.external_url`
New `SeerrConfig` section, env `STALKEER_SEERR_EXTERNAL_URL` with the alternative `SEERR_EXTERNAL_URL` like the other integrations. Not sensitive, no restart. `seerr.url` stays free for the server-to-server address a request feature would need.

### Local configuration files
`config.yml` and `charts/stalkerr/values.test.yaml` are ignored by Git, exist only in the main checkout (not in a worktree) and are presumed to hold passwords and API keys. They are edited only by inserting the Seerr block, with a script that neither prints their content nor quotes it in an error message. The value is left empty for the user to fill in.
*Alternative:* leave them to the user. Rejected: the user asked for them to be updated, and agreed to it after being warned.

## Risks / Trade-offs

- [On iOS the link opens in the in-app browser view, where the user may have to sign in to Seerr, or to the authentication proxy, again] → Accepted for this change; checked on the phone before closing it.
- [An address reachable only inside the container network gives a dead link] → The field is named "external" and the card says it is the browser's address.
- [Existing panel tests mock the API without `getSettings`] → The hook treats any failure as "no link"; tests that assert call counts are run as part of the change.
- [Seerr changes its page paths] → The paths are built in one function.

## Migration Plan

Additive: nothing to migrate, and the action stays hidden until the address is set. On rollback, a stored `seerr.external_url` override is ignored by an older version.
