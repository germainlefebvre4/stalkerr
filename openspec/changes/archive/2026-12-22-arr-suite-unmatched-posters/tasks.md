# Tasks

## 1. Confirm the external responses

These calls need the user's own API keys. The user runs them; no key, and no URL containing one, goes into the conversation or the repository.

- [x] 1.1 Call Radarr 6.4.4.10685 `GET /api/v3/movie` and record the JSON names and values of the poster entry in `images[]`; verify the host of `remoteUrl` is `image.tmdb.org`, and save a key-free sample as test data
- [x] 1.2 Call TMDB `/find/{tvdbId}?external_source=tvdb_id` for a series and verify whether `tv_results[0]` carries `poster_path`; record the answer in design.md

## 2. Movie posters from Radarr

- [x] 2.1 Read `images[]` in the Radarr client and derive the TMDB poster path; verify with unit tests on the 1.1 sample, another host, an empty `remoteUrl` and no poster entry
- [x] 2.2 Use it in the movie list when the local movie has no poster; verify with handler tests for unmatched, matched without poster, and matched with a stored poster, and that no upstream call is added

## 3. Series poster lookup

- [x] 3.1 Reserve TMDB rate-limit slots under a mutex; verify with a concurrent-requests test that keeps the minimum interval and passes `go test -race`
- [x] 3.2 Add the TMDB lookup by TVDB ID (with the details fallback if 1.2 requires it); verify against a stub server that found, empty and failed answers behave, and that a repeated lookup sends no new request
- [x] 3.3 Add `GET /api/v1/posters/series/{tvdbId}` with its cache headers; verify with handler tests for every scenario of the lookup requirements, including no TMDB client and an invalid ID
- [x] 3.4 Add `tvdb_id` to the series list entry; verify with a handler test, then add the route and field to README.md

## 4. Frontend

- [x] 4.1 Give `usePosterUrl`, `PosterSlab` and `TitleHero` a fallback URL; verify with tests that it is used only without `poster_path` and that a failed image shows the ink
- [x] 4.2 Use it in series rows and add `tvdb_id` to the types; verify with tests for a row with a stored path, with only `tvdb_id`, and with neither
- [x] 4.3 Show the row's artwork in the movie and series panels; verify with tests for an unmatched movie, a series with no matched episode and a title without poster
- [x] 4.4 Update DESIGN.md: which Arr-Suite titles have artwork; verify the sentence "only a title matched in the playlist has artwork" is gone

## 5. Integration

- [x] 5.1 Run `go test ./...` and, in `frontend/`, `npm test`, `npm run lint` and `npm run build`; verify all pass
- [x] 5.2 In the running app, check both lists and panels with a TMDB key, then without one; verify posters arrive after the series list, unmatched movies keep theirs, and no key appears in the browser's requests

## 6. Verification follow-ups

- [x] 6.1 Queue poster lookups one at a time and drop cancelled ones; verify a search is served ahead of queued lookups and a cancelled lookup sends nothing
- [x] 6.2 Ask again for a failed row poster when the list is reloaded; verify with a row test
- [x] 6.3 Keep the TMDB API key out of transport errors; verify with a test against an unreachable server
