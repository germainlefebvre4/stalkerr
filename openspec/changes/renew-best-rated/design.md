# Design

## Context

The suggestions endpoint (`internal/api/suggestions.go`) runs one linear pass per request, all in memory: `ratings.EligibleTitles` returns every eligible title with its stored score (about 16,000 rows), `rankSuggestions` weights and sorts them, then the type and `recent` filters, the Radarr/Sonarr exclusion and the cap `N` are applied, and only the requested page is hydrated from the database. The priors and the coverage are computed before any exclusion, which is a deliberate rule (a title's weighted rating must not depend on what else is filtered).

Facts that shape the approach:

- `Candidate` has no genre or year. They live on `movies.tmdb_genres` / `tmdb_year` and `tvshows.tmdb_genres` / `tmdb_year`, reached through the representative line. Genres are one text value joined with `", "` (`tmdb.FormatGenres`), in the TMDB language configured for the deployment (`en-US` by default), not a fixed vocabulary.
- `withRatingsSQL` is shared with `BackfillSelection`, which does `SELECT *` from it; the suggestions need extra columns that the backfill does not.
- `media_ratings` already keys title-level data by `(media_type, tmdb_id)`, the same identity a dismissal needs.
- `GET /suggestions` is read-only by spec. The only existing server state it reads outside the title tables is the 10-minute library snapshot.
- The frontend card is a `role="button"` element and the details sidepanel is `MediaOccurrenceDrawer`, rendered directly by `SuggestionsTab`.

See proposal.md for the motivation and the scope (A dismissals, C rotation, E facets; D is out).

## Goals / Non-Goals

**Goals:**
- A pipeline in which each new step (facet, dismissal, mode) is one more stage with the same rule as the library exclusion: applied after ranking, never altering priors, coverage or weighted ratings.
- A default request that returns exactly what it returns today.
- A rotation that is deterministic per week, so pagination stays stable and no state is stored.

**Non-Goals:**
- No change to the weighted rating, the eligibility rules, the "Recently processed" definition or the library snapshot.
- No per-request randomness, no impression tracking, no expiry of dismissals, no multi-user model.
- No poster or artwork, no "platform" facet.

## Decisions

### D1. Dismissals live in their own table keyed by title

A new table `suggestion_dismissals` with `media_type`, `tmdb_id` (unique together, same shape as `media_ratings`) and `dismissed_at`. It is added to `AutoMigrate`; no existing table changes.

Alternatives considered:
- *A flag on `movies` / `tvshows`*: rejected. A title spans several rows (one `tvshows` row per episode, `movies` unique on id and year) and those rows are rewritten by processing, so a flag would be lost or duplicated.
- *A flag on `media_ratings`*: rejected. That table is a score cache that the backfill refreshes and may prune; a user decision should not share its lifecycle, and an unscored title has no row.
- *A foreign key to the title row*: rejected. The title row may disappear (the spec lists a dismissed title that is no longer stored), and the dismissal must survive it.

### D2. One pipeline with ordered stages

```
 eligible (EligibleTitles + genre/year)
      |
      v
 rankSuggestions  ---->  priors, coverage          (unchanged, before any exclusion)
      |
      +-----> facet values (genres, decades)       from: type filter, library, dismissals
      |
      v
 filters: type, recent, genre, decade
      |
      v
 library exclusion            (existing)
      |
      v
 dismissal exclusion          (new, one set lookup per title)
      |
      +--- mode=best ------------------> first N
      |
      +--- mode=discoveries --> first K --> order by weekly hash --> first N
      |
      v
 page (limit/offset) --> hydrate lines --> response
```

The stages are independent filters over a sorted slice, so `mode`, `recent`, the facets and the type compose without special cases. Facet values are computed from the slice after the type filter and the two exclusions, before the facet and `recent` filters, which gives the "every facet stays visible" behavior of the spec with a single extra pass.

### D3. Genre and year are joined for the suggestions only

`EligibleTitles` gains the representative line's genres and year through a join added around `withRatingsSQL`, in the function used by the suggestions. `withRatingsSQL` itself and `BackfillSelection` are not touched, so the backfill query and its tests keep their shape. `Candidate` gets two fields (`Genres *string`, `Year int`). The extra work is one join on the 16,000 representative lines, in a request that already scans them all.

The year and genres are those of the representative item on purpose: they are what the card shows, so a facet never matches a title for a value the user cannot see.

### D4. Genre matching is on stored names, not on a list

Genres are split on `", "`, trimmed, and compared case-insensitively on the whole name. The facet list is built from the stored values, with one count per lower-cased name and the first spelling met as display name. There is no fixed vocabulary, because the names depend on the deployment's TMDB language and differ between movies and TV (`Action` against `Action & Adventure`). For `type=all` the list is the union, each name counted for its own titles.

Alternatives considered:
- *A genre id table*: rejected. Only names are stored; ids would need a TMDB call and a backfill, which the endpoint must never trigger.
- *A substring `LIKE`*: rejected. `Fiction` would match `Science Fiction`, and it would not work in memory where the pipeline runs.

### D5. Rotation is a hash order, not a shuffle

The window is the first K titles of the `best` order. Each is given a sort key `sha256(week | media_type | tmdb_id)` read as an unsigned 64-bit integer, where `week` is the ISO 8601 year and week in UTC (for example `2026-W52`). The window is sorted by that key ascending, ties falling back to the `best` order, and the first N are kept. The clock is the existing replaceable `suggestionsNow`.

Why a hash of the title identity:
- A seeded shuffle (`math/rand`) depends on each element's position, so removing one title changes every later draw. A per-title key does not: dismissing a title or a title entering the window never reorders the others, which the spec requires.
- It needs no stored state and no per-request randomness, so pages cannot drift.
- `sha256` is stable across Go versions and platforms, unlike the `math/rand` stream, and its cost on 300 titles is negligible. FNV was considered and dropped for its weaker low-bit mixing on short, similar strings.

The pick is uniform inside the window. A selection weighted toward the top ranks (a keyed weighted sample) was considered and left out: the window already bounds quality, and uniform is explainable ("100 among the best 300").

`suggestions.discovery_window` (default 300) is read like `suggestions.max_results`: viper default, environment binding, entry in `settings/registry.go` as file/env only. A value below N is raised to N, and an invalid value falls back to the default.

### D6. Facets are a response field, not a second endpoint

The response gains `facets: { genres: [{name, count}], decades: [{decade, count}] }`. A second endpoint would need the same candidate pass and would let the values and the list disagree between two reads. The field is additive, so existing clients are unaffected. It is also sent on the `recent=true` zone request and ignored there; the payload is a few dozen small items and not worth a switch.

### D7. Dismissal endpoints are siblings of `/suggestions`

`POST /api/v1/suggestions/dismissals` (201 first time, 200 when already dismissed), `GET /api/v1/suggestions/dismissals` (paginated, newest first, titles resolved by a left join on `movies` / `tvshows`, so unknown titles are still listed) and `DELETE /api/v1/suggestions/dismissals/:media_type/:tmdb_id` (204, idempotent). They sit in the same `v1` group and so under the same authentication as the rest of the API. Insertion uses an upsert that does nothing on conflict, which keeps the original time and is safe under a double click. No eligibility check is made at dismissal: dismissing a title that is currently owned is harmless and simply takes effect if it becomes eligible again.

### D8. Frontend: state in the hook, a dismissed view in the tab

`useSuggestions` gains `mode`, `genre` and `decade`. The mode is stored in `localStorage` like the type (`stalkeer_suggestions_mode`); the facets are not stored and are cleared when the type changes (D4 shows the values differ by type). Any change of mode or facet returns to page 1. The zone request keeps sending only the type, so the zone ignores mode and facets as the spec says. `api.getSuggestions` takes the three new options and the dismissal calls are added beside it. The dismissed view is a sub-view of the tab with its own small hook.

After a dismissal succeeds the hook reloads the list and the dismissed count, and clamps the page when it no longer exists. The reload is preferred to removing the card locally, because the refill of the list from the next ranked title only happens on the server. The card keeps its data while that reload runs, to avoid a flash of the loading state.

### D9. The card becomes a container

A `role="button"` element must not contain another button. The card is therefore restructured: the existing activatable area keeps its behavior and a separate "Not interested" button is a sibling inside the card container, out of the activatable area, so activating it never opens the details. The drawer gets an optional dismiss action, passed only by `SuggestionsTab`, so the other tabs that use `MediaOccurrenceDrawer` are unchanged.

## Risks / Trade-offs

- **Mixed genre languages** → The facet list is built from stored names. A deployment that changes `tmdb.language` holds both spellings until titles are refreshed; both appear in the list. Accepted, noted in the facet requirement ("never from a fixed list").
- **Genre vocabularies differ by type** → With `type=all`, `Action` (movies) and `Action & Adventure` (TV) are separate values. Accepted: unifying them would hide the stored data and need a mapping to maintain.
- **Titles with no genre or year are invisible to a facet** → They remain in the unfiltered list. Accepted and covered by scenarios.
- **Rotation lowers the guarantee of the top** → In `discoveries` a title at 8.9 can miss a week. Mitigated by the separate mode (the default stays strict) and by the page saying that the selection rotates.
- **Per-request cost grows** → One more join, a split of genre text and a facet pass over 16,000 titles. All in memory in a request that already scans them; to be measured in the tasks, with the existing endpoint as the baseline, and not worth a cache unless the measure says so.
- **A mistaken dismissal** → Permanent by decision, so the restore path must be easy to find: the count on the control and the view that stays reachable even when the list is empty.
- **UTC week boundary** → The rotation changes Monday 00:00 UTC, which is early Monday morning in Europe. Accepted: the exact hour does not matter for one user.

## Migration Plan

1. Deploy the backend. `AutoMigrate` creates `suggestion_dismissals`; no data is migrated and nothing existing is altered. Without any dismissal and with the default `mode=best`, responses are identical to today's, plus the additive `facets` field.
2. Deploy the frontend. An older frontend against the new backend keeps working (it ignores `facets` and sends no new parameter).
3. Rollback: redeploy the previous version. The extra table is ignored by the old code and can stay or be dropped by hand.

## Open Questions

- Whether `suggestions.discovery_window` should also be an editable app setting rather than file/env only. It follows `suggestions.max_results` for now; it can change later without touching the specs.
- Whether an "undo" toast after a dismissal is worth adding on top of the dismissed view. Left out; it would not change the API.
