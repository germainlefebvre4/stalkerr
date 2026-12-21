# Proposal

## Why

The Suggestions list is a pure function of `(score, votes)`: the same 100 titles come back on every visit. Only a newly processed title, a title that becomes owned, or the 30-day TMDB score refresh moves it, so for a catalogue of about 16,000 eligible titles the user quickly "goes in circles" on a stable top 100 whose classics are protected by the Bayesian prior. The stable ordering is deliberate (stable pagination), so renewal has to be added as explicit, user-visible mechanisms rather than by making the default ranking noisy.

## What Changes

- **Dismiss a title (permanent).** The user can mark a suggestion "not interested". The title is stored in a new table and removed from every suggestions response, before the size cap, so the next-best title of the pool takes its place. It never returns unless the user restores it. The application is single-user, so a dismissal is global and carries no user id.
- **Dismissed titles view.** A way to list dismissed titles and restore one, so a mistaken dismissal is reversible.
- **"Discoveries" mode (rotation).** A second ordering mode next to the default "Best" mode. It takes the best K titles after filters, library exclusion and dismissals, orders them by a hash of a weekly seed and the title identity, and keeps the first N. The default mode and its strict ranking are unchanged. Hash ordering means dismissing a title mid-week does not reshuffle the others.
- **Facets: genre and decade.** The user can restrict the list to a genre or a decade. The size cap applies after the facet, so each facet is its own top-N and opens titles that the global top N never shows.
- **Not in scope:** a freshness bonus (explicitly dropped), a "platform" facet (no such data is stored), impression tracking, and any change to the existing ranking formula, the "Recently processed" zone or the library exclusion.

## Capabilities

### New Capabilities
- `suggestion-dismissals`: persistent, global dismissal of suggested titles, with listing and restoration; owns the storage, the write endpoints and the rule that a dismissed title is excluded from every suggestions response.

### Modified Capabilities
- `media-suggestions-api`: adds the dismissal exclusion step, the `Discoveries` ordering mode with its weekly seed and window, the genre and decade facet parameters and the facet list; narrows "Read-Only Access" so that `GET /suggestions` stays read-only while dismissals are written through separate endpoints.
- `frontend-suggestions-page`: adds the dismiss action on a card and in the details sidepanel, the Best/Discoveries mode switch, the genre and decade filters, the dismissed titles view with restore, and the matching English and French texts.

## Impact

- **Backend:** `internal/api/suggestions.go` (pipeline: facet filter, dismissal exclusion, mode ordering), `internal/ratings/candidates.go` (candidates need genre and year, joined from `movies` and `tvshows`), a new model and `AutoMigrate` entry, new handlers and routes, `internal/config/config.go` (window size K, next to `suggestions.max_results`).
- **Frontend:** `SuggestionsTab.tsx`, `SuggestionCard.tsx`, `useSuggestions.ts`, `services/api.ts`, `types.ts`, the locale catalogs and their parity test.
- **Data:** one new table, created by `AutoMigrate`, with no change to existing tables.
- **Compatibility:** the default request (no new parameter) returns the same list as today. No existing API field is removed or renamed.
- **Risks:** genre names are stored as localized text in the TMDB language of the deployment, so the facet list has to be derived from stored data, and a deployment that changes language holds mixed names until a refresh; a TV show can span several `tvshows` rows (one per episode), so genre and year must be resolved to one value per title.
