# Proposal

## Why

The detail panels show the TMDB and Rotten Tomatoes scores of a title, but only a logo link for IMDb. Seerr, used beside Stalkeer, shows the IMDb score, and it is one of the references for choosing what to watch.

## What Changes

- The ratings row gains an IMDb badge: logo and score as a percentage (6.5/10 reads 65%), linking to the title's IMDb page. Without a score it stays a logo link, like the TMDB badge.
- The IMDb icon leaves the external links, so the panel holds a single link to IMDb.
- The score comes from the MDBList answer already fetched for Rotten Tomatoes: no extra request, no new credential. It follows the same cache and failure rules.
- `GET /api/v1/items/:id/ratings` and its by-title variant return an optional `imdb` score.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `media-ratings`: the IMDb score joins the ratings served and cached, and the TMDB and IMDb badges are the panel's links to those pages.

## Impact

- Backend: `internal/external/mdblist`, `internal/ratings`, `internal/api` (response), `internal/models/media_rating.go`.
- Database: three columns added to `media_ratings` by the automatic migration. An entry cached before the change is refreshed once on its next request.
- Frontend: `RatingsBadges`, `ExternalLinks`, `TitleHero`, types, `fr` and `en` locales.
- Docs: `README.md`, `DESIGN.md`, `docs/RATINGS.md`.
