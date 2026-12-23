# Proposal

## Why

A title read in a detail panel (Playlist, Suggestions, Radarr/Sonarr) is often one the household wants to ask for in Seerr. Today that means leaving Stalkeer, opening Seerr and searching for the title again. One tap from the panel to the title's Seerr page removes the search.

## What Changes

- The title header of the detail panels offers an "Open in Seerr" action that leads to the movie or TV show page of that title in Seerr, identified by its TMDB id.
- The header is shared, so the action appears in every panel that presents a title: Playlist title panel and track details, Suggestions, Radarr/Sonarr (movie and series), Downloads and Errors.
- A new applicative setting, `seerr.external_url`, holds the address of Seerr as the browser of the phone or desktop reaches it. It is empty by default, and then no action is shown.
- The setting is available from the configuration file, the environment, the Helm chart, Docker Compose and a new Seerr card in Settings > Integrations.
- The link is a standard web link that opens outside the dashboard. A web page cannot choose the device's default browser nor open another installed web app: from Stalkeer installed on an iOS home screen, the page opens in the in-app browser view. This is accepted for this change and is to be checked on the household's phone.

Not in this change: requesting a title in Seerr from Stalkeer, showing the request or availability state of a title, storing a Seerr API key, and any server-side call to Seerr. Requesting is planned as a later change.

## Capabilities

### New Capabilities
- `seerr-title-link`: how the dashboard leads from a title to its page in Seerr: when the action is offered, where it points, and how the Seerr address is set.

### Modified Capabilities
- `app-settings`: `seerr.external_url` joins the overridable applicative settings fields.

## Impact

- Backend: `internal/config/config.go` (new `seerr` section and environment bindings), `internal/settings/registry.go` and its tests.
- Frontend: `TitleHero.tsx`, a hook reading the setting, `settingsFieldGroups.ts`, `IntegrationsSection.tsx`, `playlist.css`, `fr` and `en` locales, and their tests.
- Deployment and docs: Helm chart (`values.yaml`, `values.schema.json`, `configmap.yaml`, chart README), `docker-compose.yml`, `.env.example`, `config.yml.example`, `README.md`, `DESIGN.md`.
- Local files outside Git, in the main checkout: `config.yml` and `charts/stalkerr/values.test.yaml` receive the same empty setting. They are part of no commit or pull request.
- No new API endpoint, no database migration, no new dependency, no secret.
