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

- **Rotten Tomatoes is lazy**: the MDBList scores are fetched when the sidepanel is opened for an item, never during `stalkeer process`, enrichment or metadata backfill. Endpoint: `GET /api/v1/items/:id/ratings`.
- **TMDB scores are also pre-fetched in bulk**: at the end of each `stalkeer process` run, a bounded step looks up the TMDB score of candidate titles (matched, processed, not yet owned) so the [Suggestions page](#suggestions-and-score-coverage) can rank them from stored data. It calls TMDB only, never MDBList, and writes the same `media_ratings` entry the sidepanel reads, so both show the same number. It is skipped with `--skip-tmdb` or when TMDB is disabled.
- **Per title, not per episode**: scores are cached in the `media_ratings` table keyed by media type and TMDB id, so all episodes of a series share one entry and one upstream lookup.
- **72h cache**: a cached source is fresh for 72 hours; the next request after that refreshes it. TMDB and MDBList refresh independently, so adding a key later does not refetch the TMDB score.
- **7 days maximum**: if MDBList fails (timeout, rate limit, error) the cached Rotten Tomatoes values are served while younger than 7 days (the caching window MDBList allows); older values are never served. A rejected key shows no Rotten Tomatoes badge and logs a warning that does not contain the key.
- **Unknown titles are cached too**: a title MDBList does not know costs one request per 72 hours. Transient failures are never cached as "no data".
- **Rate limits**: an HTTP 429 from MDBList is honored; Stalkeer sends no further request until the `Retry-After` delay has elapsed.

## Suggestions and score coverage

The Suggestions page ranks well-rated titles you do not own yet by their TMDB score, weighted by the number of votes. It reads stored scores only, so a title appears once its score has been fetched:

- Recently processed titles (a `processed` line created in the last 7 days) are scored first, then the rest of the backlog (most recent first), then results older than 30 days are refreshed.
- Each run is bounded by `tmdb.ratings_backfill_max_titles` (default 2,000 titles) and `tmdb.ratings_backfill_budget` (default 10 minutes), whichever comes first, and stops early on a TMDB rate limit. A catalogue of about 16,000 titles is therefore scored over several nightly runs; results are stored as each title arrives, so an interrupted run loses nothing.
- Each run logs one line, `TMDB ratings backfill finished`, with the selected, scored, no-data and failed counts and how many titles remain.
- **Coverage hint**: while some titles of the selected type have no score yet, the page shows how many are scored out of how many are eligible (for example "12,000 of 16,000 titles are scored"). The ranking is partial until the hint disappears. To drain the backlog faster, raise `tmdb.ratings_backfill_max_titles` temporarily, within the job deadline.
- A title for which TMDB reports no votes is stored as "no data" and is not ranked, nor looked up again for 30 days.

### Size of the list and titles already in Radarr or Sonarr

- **Bounded list**: the page shows only the best-ranked titles, `suggestions.max_results` of them (default 100, environment `STALKEER_SUGGESTIONS_MAX_RESULTS`), not the whole catalogue. The coverage hint is unaffected by this limit.
- **Titles already in Radarr or Sonarr are never suggested**, whether they are monitored or not and whether anything has been downloaded or not. Movies are matched by TMDB id against Radarr. TV shows are matched against Sonarr by TVDB id, or by TMDB id (reported by Sonarr v4). Titles and years are never compared, so a series for which Sonarr reports neither id of ours may still be suggested. Titles are removed after ranking and before the limit, so the list stays full.
- The Radarr and Sonarr libraries are read at most once every 10 minutes (a failed read is not retried for 30 seconds), with read-only requests. A title you just added to Radarr or Sonarr can therefore stay suggested for a few minutes.
- **When a library cannot be read**: if Radarr or Sonarr is configured but does not answer, the list is still shown without that exclusion and the page displays a notice naming the service when it concerns the selected type (Radarr for movies, Sonarr for TV shows), so titles you already hold may appear. A service that is not configured is ignored without any notice.
- Ranks never depend on the libraries: a title's weighted rating is the same whether or not Radarr or Sonarr could be read.

## Quota and terms

MDBList's free tier allows 1,000 requests per day per account. Thanks to lazy loading, per-title caching and negative caching, a self-hosted instance used by one person stays far below that.

This integration is designed for **personal, self-hosted use with your own MDBList key**. Displaying the data publicly to other people (a shared or hosted instance) is subject to MDBList's terms and may require a paid tier. Rotten Tomatoes and TMDB names and logos belong to their respective owners; the badges use simple pictograms, not official artwork.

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
