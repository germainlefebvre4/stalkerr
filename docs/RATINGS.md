# Ratings in the Track Details Panel

The track details sidepanel (Playlist tab and Radarr/Sonarr tab) shows up to three score badges for an item matched to a movie or a TV show:

| Badge | Source | Needs |
|-------|--------|-------|
| Tomatometer (critics) | Rotten Tomatoes, through [MDBList](https://mdblist.com) | an MDBList API key |
| Popcornmeter (audience) | Rotten Tomatoes, through MDBList | an MDBList API key |
| TMDB user score | TMDB | the existing TMDB key (nothing else) |

Each badge shows its pictogram (fresh/rotten tomato, full/spilled popcorn bucket, TMDB logo) and an integer percentage. Hovering or focusing a badge shows the number of votes or reviews behind the score, and the Rotten Tomatoes badges link to the title's Rotten Tomatoes page when that link is known (the TMDB page stays reachable through the panel's TMDB button). A score that is unavailable simply has no badge: the panel never shows an error for ratings.

The Tomatometer and Popcornmeter are *fresh* / *full bucket* from 60% and above, *rotten* / *spilled bucket* below.

## Enabling Rotten Tomatoes scores (optional)

The MDBList key is optional. Without it, only the TMDB score is shown.

1. Create a free account at <https://mdblist.com> and copy your API key from your preferences page.
2. Provide the key in one of these ways (same precedence as the other settings: a value saved from the UI overrides the file/environment):

| Where | Name |
|-------|------|
| Configuration page → Integrations → MDBList | `API key` field (masked, applies immediately, no restart) |
| `config.yml` | `mdblist.api_key` |
| Environment variable | `MDBLIST_API_KEY` (or `STALKEER_MDBLIST_API_KEY`) |
| Docker Compose / `.env` | `MDBLIST_API_KEY` |
| Helm | `secrets.mdblistApiKey`, or a `mdblist-api-key` entry in `secrets.existingSecret` (exposed to the API as `MDBLIST_API_KEY`) |

The key is a secret: the settings API reports only whether it is set, and it is never written to logs or API responses.

## How it works

- **Lazy**: scores are fetched when the sidepanel is opened for an item, never during `stalkeer process`, enrichment or metadata backfill. Endpoint: `GET /api/v1/items/:id/ratings`.
- **Per title, not per episode**: scores are cached in the `media_ratings` table keyed by media type and TMDB id, so all episodes of a series share one entry and one upstream lookup.
- **72h cache**: a cached source is fresh for 72 hours; the next request after that refreshes it. TMDB and MDBList refresh independently, so adding a key later does not refetch the TMDB score.
- **7 days maximum**: if MDBList fails (timeout, rate limit, error) the cached Rotten Tomatoes values are served while younger than 7 days (the caching window MDBList allows); older values are never served. A rejected key shows no Rotten Tomatoes badge and logs a warning that does not contain the key.
- **Unknown titles are cached too**: a title MDBList does not know costs one request per 72 hours. Transient failures are never cached as "no data".
- **Rate limits**: an HTTP 429 from MDBList is honored; Stalkeer sends no further request until the `Retry-After` delay has elapsed.

## Quota and terms

MDBList's free tier allows 1,000 requests per day per account. Thanks to lazy loading, per-title caching and negative caching, a self-hosted instance used by one person stays far below that.

This integration is designed for **personal, self-hosted use with your own MDBList key**. Displaying the data publicly to other people (a shared or hosted instance) is subject to MDBList's terms and may require a paid tier. When Rotten Tomatoes data is shown, the panel displays the required "Data via MDBList" attribution linking to mdblist.com. Rotten Tomatoes and TMDB names and logos belong to their respective owners; the badges use simple pictograms, not official artwork.

## API response

```json
{
  "tmdb": { "score": 86, "votes": 1386 },
  "rotten_tomatoes": {
    "tomatometer":  { "score": 84, "votes": 68, "fresh": true },
    "popcornmeter": { "score": 76, "votes": 1000 },
    "url": "https://www.rottentomatoes.com/tv/mobland"
  },
  "rotten_tomatoes_status": "ok"
}
```

Every score is omitted when unknown. `rotten_tomatoes_status` is `ok`, `not_configured` (no MDBList key) or `unavailable` (MDBList failed or rejected the key); it is informational and not shown in the UI. The endpoint answers `404` for an unknown item and for an item with no matched movie or TV show.
