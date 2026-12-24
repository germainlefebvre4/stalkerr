# Ratings in the Track Details Panel

The track details sidepanel (Playlist tab and Radarr/Sonarr tab) shows up to four score badges for an item matched to a movie or a TV show:

| Badge | Source | Needs |
|-------|--------|-------|
| Tomatometer (critics) | Rotten Tomatoes, through [MDBList](https://mdblist.com) | an MDBList API key |
| Popcornmeter (audience) | Rotten Tomatoes, through MDBList | an MDBList API key |
| IMDb score | IMDb, through MDBList | an MDBList API key |
| TMDB user score | TMDB | the existing TMDB key (nothing else) |

Each badge shows its pictogram (fresh/rotten tomato, full/spilled popcorn bucket, TMDB logo, IMDb logo) and an integer percentage (an IMDb 6.5/10 reads 65%). Hovering or focusing a badge shows the number of votes or reviews behind the score, and the Rotten Tomatoes badges link to the title's Rotten Tomatoes page when that link is known and the TMDB and IMDb badges to the title's page there. An unavailable score simply has no badge, except TMDB and IMDb, which stay as a bare logo link when the page is known: the panel never shows an error for ratings.

The Tomatometer and Popcornmeter are *fresh* / *full bucket* from 60% and above, *rotten* / *spilled bucket* below.

## Enabling Rotten Tomatoes and IMDb scores (optional)

The MDBList key is optional. Without it, only the TMDB score is shown (the IMDb badge is then a bare link).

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

- **MDBList is lazy**: its scores (Rotten Tomatoes and IMDb, from a single request) are fetched when the sidepanel is opened for an item, never during `stalkeer process`, enrichment or metadata backfill. Endpoint: `GET /api/v1/items/:id/ratings`.
- **TMDB scores are also pre-fetched in bulk**: at the end of each `stalkeer process` run, a bounded step looks up the TMDB score of candidate titles (matched, processed, not yet owned) so the [Suggestions page](#suggestions-and-score-coverage) can rank them from stored data. It calls TMDB only, never MDBList, and writes the same `media_ratings` entry the sidepanel reads, so both show the same number. It is skipped with `--skip-tmdb` or when TMDB is disabled.
- **Per title, not per episode**: scores are cached in the `media_ratings` table keyed by media type and TMDB id, so all episodes of a series share one entry and one upstream lookup.
- **72h cache**: a cached source is fresh for 72 hours; the next request after that refreshes it. TMDB and MDBList refresh independently, so adding a key later does not refetch the TMDB score.
- **7 days maximum**: if MDBList fails (timeout, rate limit, error) the cached Rotten Tomatoes and IMDb values are served while younger than 7 days (the caching window MDBList allows); older values are never served. A rejected key shows no Rotten Tomatoes badge and logs a warning that does not contain the key.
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

- **Bounded list**: the page shows only the best-ranked titles, `suggestions.max_results` of them (default 100, environment `STALKEER_SUGGESTIONS_MAX_RESULTS`), not the whole catalogue. The coverage hint is unaffected by this limit. The [dismissals, Discoveries mode and genre/decade filters](#renewing-the-list-dismissals-discoveries-and-filters) below renew it without changing the ranking.
- **Changing the size from the interface**: Configuration page, "Advanced" tab, "Suggestions" card. It accepts a whole number of at least 1 and applies without a restart. A value saved there wins over the configuration file and the environment variable until you reset it. It also caps the "Recently processed" zone, so a value below 12 shortens that zone too. From `suggestions.discovery_window` upwards (300 by default), the Discoveries mode shows the same titles as "Best" in a weekly order, instead of renewing them.
- **Titles already in Radarr or Sonarr are never suggested**, whether they are monitored or not and whether anything has been downloaded or not. Movies are matched by TMDB id against Radarr. TV shows are matched against Sonarr by TVDB id, or by TMDB id (reported by Sonarr v4). Titles and years are never compared, so a series for which Sonarr reports neither id of ours may still be suggested. Titles are removed after ranking and before the limit, so the list stays full.
- The Radarr and Sonarr libraries are read at most once every 10 minutes (a failed read is not retried for 30 seconds), with read-only requests. A title you just added to Radarr or Sonarr can therefore stay suggested for a few minutes.
- **When a library cannot be read**: if Radarr or Sonarr is configured but does not answer, the list is still shown without that exclusion and the page displays a notice naming the service when it concerns the selected type (Radarr for movies, Sonarr for TV shows), so titles you already hold may appear. A service that is not configured is ignored without any notice.
- Ranks never depend on the libraries: a title's weighted rating is the same whether or not Radarr or Sonarr could be read.

### Renewing the list: dismissals, Discoveries and filters

The ranked list is deliberately stable, so renewing it is explicit. All three mechanisms are applied after ranking, like the library exclusion: a title's weighted rating and the coverage hint never change because of them.

- **Not interested (dismissals)**: the "Not interested" button on a card, or in the details panel opened from a suggestion, removes a title for good. It is removed before the limit, so the next best title takes its place. The application has a single user, so a dismissal is global and has no expiry. It identifies a title, not a playlist line: dismissing a series dismisses the whole series. It only writes a row of its own, and never touches a playlist item, Radarr, Sonarr, TMDB or MDBList. The "Dismissed titles" view lists them, newest first, with a "Restore" button (a title no longer stored is still listed, by media type and TMDB id).
- **Best / Discoveries**: "Best" is the strict ranking and the default. "Discoveries" takes the best `suggestions.discovery_window` titles (default 300, never below `suggestions.max_results`), after the filters, the library exclusion and the dismissals, and shows `suggestions.max_results` of them in a weekly order. The order depends only on the ISO week (UTC), the media type and the TMDB id, so it is the same all week, pages never repeat or skip a title, and dismissing a title does not reshuffle the others. It changes on Monday 00:00 UTC. Scores shown are always the real ones.
- **Genre and decade filters**: restrict the list to one or several genres (whole name, case-insensitive) and/or decades. A title matches when it has at least one of the ticked genres and belongs to one of the ticked decades. The limit is applied after the filter, so a filter shows its own best titles, including ones the global list never reaches. Titles with no stored genre or year are only in the unfiltered list. The values offered come from the stored data of the selected type, and genre names are in the TMDB language of your deployment (`tmdb.language`), so they are not translated by the page. Genres and decades are matched on the item shown on the card. A genre's count follows the ticked decades and a decade's count the ticked genres; a value with no title cannot be ticked. Changing the media type keeps the ticked values the new type also has and unticks the others.
- **Series genres**: TMDB classifies series with a list of its own, so the filters read a series genre as the movie genres it covers: "Action & Adventure" counts as "Action" and "Adventure", "Sci-Fi & Fantasy" as "Science Fiction" and "Fantasy", "War & Politics" as "War". This applies when `tmdb.language` is English or French; in another language series genres are listed as stored. Cards keep showing the stored names.

The "Recently processed" zone ignores the mode and the filters (it keeps the selected media type) but never shows a dismissed title.

`suggestions.discovery_window` is read from the configuration file or the environment (`STALKEER_SUGGESTIONS_DISCOVERY_WINDOW`) only; an invalid value (zero or negative) falls back to 300.

#### API

`GET /api/v1/suggestions` accepts, besides `type`, `recent`, `limit` and `offset`:

| Parameter | Values | Default | Effect |
|-----------|--------|---------|--------|
| `mode` | `best`, `discoveries` | `best` | Ordering mode; any other value answers `400` (`invalid_mode`) |
| `genre` | a genre name, repeatable | none | Only titles that have at least one of these genres; an empty value is ignored |
| `decade` | a year that is a multiple of 10, such as `1980`, repeatable | none | Only titles from `decade` to `decade + 9` for one of these decades; any other value answers `400` (`invalid_decade`) |

The response gains a `facets` field next to `coverage` and `library`: `{"genres": [{"name": "Drama", "count": 412}], "decades": [{"decade": 1990, "count": 230}]}`. Genres are sorted by name and decades from the most recent. The values are those of the requested `type` after the library and dismissal exclusions, before the limit, and do not depend on `genre`, `decade`, `recent` or `mode`. Their counts are taken before the limit too: a genre's count follows `decade` and a decade's count follows `genre`, so a count may be 0. `genre` also accepts a series genre as stored, such as `Action & Adventure`. `GET /api/v1/suggestions` still reads only: it writes nothing and never calls TMDB or MDBList.

Dismissals have their own endpoints, under the same authentication as the rest of the API:

| Method and path | Answer |
|-----------------|--------|
| `POST /api/v1/suggestions/dismissals` with `{"media_type": "movie", "tmdb_id": 603}` | `201` the first time, `200` when already dismissed (the original time is kept), `400` for a media type other than `movie` or `tv` or an id that is not positive |
| `GET /api/v1/suggestions/dismissals?limit=20&offset=0` | `200`, the usual `data` / `total` / `limit` / `offset` / `total_pages` envelope, newest first; each entry has `media_type`, `tmdb_id`, `dismissed_at` and, when the title is still stored, `title` and `year` |
| `DELETE /api/v1/suggestions/dismissals/{media_type}/{tmdb_id}` | `204`, also for a title that is not dismissed; `400` for an invalid media type or id |

```bash
curl -s 'http://localhost:8080/api/v1/suggestions?mode=discoveries&genre=Thriller&genre=Crime&decade=1990&decade=2000&limit=20'
curl -s -X POST 'http://localhost:8080/api/v1/suggestions/dismissals' \
  -H 'Content-Type: application/json' -d '{"media_type":"movie","tmdb_id":603}'
curl -s 'http://localhost:8080/api/v1/suggestions/dismissals'
curl -s -X DELETE 'http://localhost:8080/api/v1/suggestions/dismissals/movie/603'
```

## Quota and terms

MDBList's free tier allows 1,000 requests per day per account. Thanks to lazy loading, per-title caching and negative caching, a self-hosted instance used by one person stays far below that.

This integration is designed for **personal, self-hosted use with your own MDBList key**. Displaying the data publicly to other people (a shared or hosted instance) is subject to MDBList's terms and may require a paid tier. Rotten Tomatoes and TMDB names and logos belong to their respective owners; the badges use simple pictograms, not official artwork.

## API response

```json
{
  "tmdb": { "score": 86, "votes": 1386 },
  "imdb": { "score": 83, "votes": 91000 },
  "rotten_tomatoes": {
    "tomatometer":  { "score": 84, "votes": 68, "fresh": true },
    "popcornmeter": { "score": 76, "votes": 1000 },
    "url": "https://www.rottentomatoes.com/tv/mobland"
  },
  "rotten_tomatoes_status": "ok"
}
```

Every score is omitted when unknown. `rotten_tomatoes_status` is `ok`, `not_configured` (no MDBList key) or `unavailable` (MDBList failed or rejected the key); it is informational and not shown in the UI. The endpoint answers `404` for an unknown item and for an item with no matched movie or TV show.
