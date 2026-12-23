# Tasks

## 1. IMDb score (backend)

- [x] 1.1 Read the `imdb` entry of MDBList's ratings as a percentage; verify with `go test ./internal/external/mdblist/...`
- [x] 1.2 Cache it in `media_ratings`, refreshing once the entries written before, and return it from the ratings endpoints; verify with `go test ./internal/ratings/... ./internal/api/...`

## 2. IMDb badge (frontend)

- [x] 2.1 Show the IMDb badge after the TMDB one, with `fr` and `en` labels, and remove the IMDb icon from the external links; verify with `npm test`, `npm run lint` and `npm run build`

## 3. Documentation

- [x] 3.1 Describe the badge and the `imdb` field in `README.md`, `DESIGN.md` and `docs/RATINGS.md`
