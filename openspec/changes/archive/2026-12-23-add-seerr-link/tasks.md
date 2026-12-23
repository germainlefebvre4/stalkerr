# Tasks

## 1. Setting `seerr.external_url` (backend)

- [x] 1.1 Add the `seerr` section with `external_url` to `internal/config/config.go`, bound to `STALKEER_SEERR_EXTERNAL_URL` and `SEERR_EXTERNAL_URL`, empty by default; verify with config tests for the default and both variables (`go test ./internal/config/...`)
- [x] 1.2 Register `seerr.external_url` in `internal/settings/registry.go` (string, not sensitive, no restart) and add it to the expected keys of `registry_test.go`; verify `go test ./internal/settings/... ./internal/api/...` passes, including the reflection test
- [x] 1.3 Document the setting in `.env.example` and `docker-compose.yml`; verify `docker compose config` shows `SEERR_EXTERNAL_URL` on the services that receive the other integration variables
- [x] 1.4 Add a `seerr` section with `external_url: ""` to `config.yml.example` (with a comment giving the expected format) and to the local `config.yml` of the main checkout (untracked, see design.md "Local configuration files"), without printing its content; verify each file has exactly one top-level `seerr:` key and still parses as YAML, reporting only success or failure for the local file

## 2. Seerr card in Settings (frontend)

- [x] 2.1 Add `SEERR_FIELDS` to `settingsFieldGroups.ts`, include it in `INTEGRATIONS_SETTINGS_KEYS`, and render a Seerr card without connection test in `IntegrationsSection.tsx`, with `fr` and `en` title, label and description (the address the browser uses, with `http://` or `https://`); verify with `IntegrationsSection.test.tsx` cases for display, saving, clearing, and the absence of a test action

## 3. "Open in Seerr" action (frontend)

- [x] 3.1 Add a function building the Seerr page URL from the address, media type and TMDB id; verify with unit tests for movie, TV show, trailing slash, sub-path, query and fragment dropped, empty value, missing scheme, `javascript:` and missing TMDB id
- [x] 3.2 Add the hook reading `seerr.external_url` once per page load (design decision 4), dropped when the field is saved or cleared; verify with tests for a single request across two panels, a failed read that is retried and shows nothing, and a new value after saving
- [x] 3.3 Render the link in the foot of `TitleHero.tsx` with `fr` ("Ouvrir dans Seerr") and `en` labels; verify with `TitleHero.test.tsx` cases for movie, TV show, no address and unmatched title, and the `target` and `rel` attributes
- [x] 3.4 Show it as the Seerr logo in `ExternalLinks` (readable in both themes, at least 2.75rem on touch screens, visible focus); verify on the running app at desktop and phone widths, in both themes, over a light and a dark poster
- [x] 3.5 Describe the action in the title hero paragraph of `DESIGN.md`; verify the text matches what 3.4 shipped

## 4. Deployment and user documentation

- [x] 4.1 Add `config.seerr.external_url` (empty) to the Helm `values.yaml`, describe it in `values.schema.json`, render it in `configmap.yaml` only when set, and document it in the chart README; verify `helm lint`, then `helm template` with and without the value
- [x] 4.2 Add `config.seerr.external_url: ""` to the local `charts/stalkerr/values.test.yaml` of the main checkout (untracked, see design.md "Local configuration files"), without printing its content; verify the key is present once and `helm template -f` with that file succeeds, with the rendered output discarded
- [x] 4.3 Add a Seerr section to `README.md` (what the action does, the setting, the iOS in-app view); verify the documented names match 1.1

## 5. Integration checks

- [x] 5.1 Run `go test ./...`, then in `frontend/` `npm run test`, `npm run lint` and `npm run build`; verify all pass
- [x] 5.2 On the running app, set the address and check the action in the Playlist title panel, track details, Suggestions, a Radarr movie, a Sonarr series, a download and an error; verify each opens the matching Seerr page
- [x] 5.3 On the household's phone, from the installed dashboard, follow the action; verify the Seerr page opens and the panel is still there on return, and record where it opened and whether a new sign-in was asked
