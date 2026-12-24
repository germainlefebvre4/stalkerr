package api

import (
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glefebvre/stalkeer/internal/config"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/ratings"
	"github.com/glefebvre/stalkeer/internal/settings"
)

const (
	suggestionTypeAll = "all"
	suggestionTypeTV  = "tv"
	suggestionTypeMov = "movie"
)

// defaultSuggestionsMax is the size of the ranking when `suggestions.max_results`
// is unset or invalid.
const defaultSuggestionsMax = 100

// defaultDiscoveryWindow is the number of best titles the discoveries mode draws
// from when `suggestions.discovery_window` is unset or invalid.
const defaultDiscoveryWindow = 300

// Ordering modes of the ranked list.
const (
	suggestionModeBest        = "best"
	suggestionModeDiscoveries = "discoveries"
)

// suggestionsNow is the clock of the suggestions endpoint, replaceable in tests.
var suggestionsNow = time.Now

// suggestionsMaxResults returns how many best-ranked titles the endpoint
// exposes, the override stored from the interface included; replaceable in
// tests. Call it once per request, so that a request applies a single value.
var suggestionsMaxResults = configuredSuggestionsMax

func configuredSuggestionsMax() int {
	if cfg := settings.Effective(); cfg.Suggestions.MaxResults >= 1 {
		return cfg.Suggestions.MaxResults
	}
	return defaultSuggestionsMax
}

// suggestionsDiscoveryWindow returns the configured size K of the discoveries
// window; replaceable in tests. Use effectiveDiscoveryWindow for the value the
// endpoint applies.
var suggestionsDiscoveryWindow = configuredDiscoveryWindow

func configuredDiscoveryWindow() int {
	if cfg := config.Get(); cfg != nil && cfg.Suggestions.DiscoveryWindow >= 1 {
		return cfg.Suggestions.DiscoveryWindow
	}
	return defaultDiscoveryWindow
}

// effectiveDiscoveryWindow is the window the discoveries mode applies: the
// configured size, raised to the maximum list size limitMax when smaller, so
// the selection can always fill the list.
func effectiveDiscoveryWindow(limitMax int) int {
	return max(suggestionsDiscoveryWindow(), limitMax)
}

// rankedTitle is an eligible title with a usable TMDB score and its weighted
// rating.
type rankedTitle struct {
	cand   ratings.Candidate
	score  int
	votes  int
	weight float64
}

// typeCoverage counts eligible and scored titles of one media type.
type typeCoverage struct {
	eligible, scored int
}

// rankSuggestions weights every scored title and returns them best first,
// together with the score coverage per media type.
//
// The weighted rating is WR = v/(v+m)·R + m/(v+m)·C with R the TMDB score on a
// 0-10 scale, v the vote count, C the mean R and m the median vote count of the
// eligible scored titles of the same media type. The priors are computed over
// all eligible scored titles of the type, never over a filtered subset, so a
// title's weighted rating is the same whatever the request filters. A title
// without a usable score (not scored yet, no data, zero votes) is not ranked.
//
// Ties are broken by higher vote count, then by media type and TMDB id, which
// gives a total order and therefore stable pages.
func rankSuggestions(cands []ratings.Candidate) (ordered []rankedTitle, coverage map[string]*typeCoverage) {
	coverage = map[string]*typeCoverage{
		suggestionTypeMov: {},
		suggestionTypeTV:  {},
	}
	byType := map[string][]rankedTitle{}

	for _, cand := range cands {
		cov := coverage[cand.MediaType]
		if cov == nil {
			continue
		}
		cov.eligible++
		if cand.TMDBScore == nil || cand.TMDBVotes == nil || *cand.TMDBVotes <= 0 {
			continue
		}
		cov.scored++
		byType[cand.MediaType] = append(byType[cand.MediaType], rankedTitle{
			cand: cand, score: *cand.TMDBScore, votes: *cand.TMDBVotes,
		})
	}

	var ranked []rankedTitle
	for _, titles := range byType {
		c, m := priors(titles)
		for i := range titles {
			r := float64(titles[i].score) / 10
			v := float64(titles[i].votes)
			titles[i].weight = v/(v+m)*r + m/(v+m)*c
		}
		ranked = append(ranked, titles...)
	}

	sort.Slice(ranked, func(i, j int) bool {
		a, b := ranked[i], ranked[j]
		if a.weight != b.weight {
			return a.weight > b.weight
		}
		if a.votes != b.votes {
			return a.votes > b.votes
		}
		if a.cand.MediaType != b.cand.MediaType {
			return a.cand.MediaType < b.cand.MediaType
		}
		return a.cand.TMDBID < b.cand.TMDBID
	})
	return ranked, coverage
}

// priors returns C (mean score on a 0-10 scale) and m (median vote count) of
// the given non-empty set of scored titles.
func priors(titles []rankedTitle) (c, m float64) {
	votes := make([]int, len(titles))
	var sum float64
	for i, t := range titles {
		sum += float64(t.score) / 10
		votes[i] = t.votes
	}
	sort.Ints(votes)
	n := len(votes)
	if n%2 == 1 {
		m = float64(votes[n/2])
	} else {
		m = float64(votes[n/2-1]+votes[n/2]) / 2
	}
	return sum / float64(n), m
}

// listSuggestions serves GET /api/v1/suggestions: well-rated titles that are
// processed but not owned, best weighted TMDB rating first (or, in the
// "discoveries" mode, a weekly selection among the best). It reads stored data
// (dismissals included) and, through a short-lived snapshot, the Radarr and
// Sonarr libraries to leave out titles they already hold. It never calls TMDB
// or MDBList, writes nothing and starts no scoring job.
//
// Every step after the ranking is a filter over the sorted slice that never
// touches the priors, the coverage or a title's weighted rating:
//
//	rank -> type -> library -> dismissals -> (facet values) -> recent, genre,
//	decade -> mode (best | discoveries) -> cap -> page
func (s *Server) listSuggestions(c *gin.Context) {
	f, ok := parseSuggestionFilters(c)
	if !ok {
		return
	}

	limit, offset := parsePagination(c)
	db := database.Get()

	cands, err := ratings.EligibleTitles(db, suggestionsNow())
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to load suggestions")
		return
	}

	ranked, byType := rankSuggestions(cands)

	var cov SuggestionsCoverage
	for _, t := range []string{suggestionTypeMov, suggestionTypeTV} {
		if f.mediaType == suggestionTypeAll || f.mediaType == t {
			cov.Eligible += byType[t].eligible
			cov.Scored += byType[t].scored
		}
	}

	matching := make([]rankedTitle, 0, len(ranked))
	for _, r := range ranked {
		if f.mediaType == suggestionTypeAll || r.cand.MediaType == f.mediaType {
			matching = append(matching, r)
		}
	}

	// Titles already held by Radarr or Sonarr and titles the user dismissed are
	// removed after ranking, so the priors and the coverage above do not depend
	// on whether a library could be read or on what is dismissed. A library
	// that is not available excludes nothing.
	library := s.arrLibLookup()
	matching, err = excludeHeldTitles(matching, library)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to resolve library exclusions")
		return
	}
	dismissed, err := loadDismissedSet(db)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to load dismissed titles")
		return
	}
	matching = excludeDismissed(matching, dismissed)

	// The facet values describe what the user can pick, so they are taken
	// before the facet, recent and mode filters: selecting a value never hides
	// the others. Only their counts follow the selection of the other facet.
	vocabulary := newGenreVocabulary(suggestionsMetadataLanguage())
	facets := buildFacets(matching, f, vocabulary)

	matching = filterSuggestions(matching, f, vocabulary)

	// The ranking is bounded after the filters and the exclusions: the page,
	// `total` and `total_pages` describe the N titles of the mode only. The
	// coverage above is not affected by the cap.
	limitMax := suggestionsMaxResults()
	switch f.mode {
	case suggestionModeDiscoveries:
		matching = discoveriesSelection(matching, effectiveDiscoveryWindow(limitMax), limitMax, suggestionsNow())
	default:
		if len(matching) > limitMax {
			matching = matching[:limitMax]
		}
	}

	total := int64(len(matching))
	page := matching[min(offset, len(matching)):min(offset+limit, len(matching))]

	entries, err := loadSuggestionEntries(page)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to load suggested items")
		return
	}

	c.JSON(http.StatusOK, SuggestionsResponse{
		PaginatedResponse: PaginatedResponse{
			Data:       entries,
			Total:      total,
			Limit:      limit,
			Offset:     offset,
			TotalPages: int(math.Ceil(float64(total) / float64(limit))),
		},
		Coverage: cov,
		Library:  SuggestionsLibrary{Radarr: library.radarr.status, Sonarr: library.sonarr.status},
		Facets:   facets,
	})
}

// suggestionFilters are the validated query parameters of GET /suggestions.
type suggestionFilters struct {
	mediaType  string
	recentOnly bool
	mode       string
	// genres are the requested genre names, empty for none. A title matches
	// when it has at least one of them.
	genres []string
	// decades are the requested decades (1980), empty for none. A title matches
	// when it belongs to one of them.
	decades []int
}

// parseSuggestionFilters reads and validates the `type`, `recent`, `mode`,
// `genre` and `decade` query parameters, the last two repeatable. It answers
// `400` itself and returns ok=false when a value is invalid.
func parseSuggestionFilters(c *gin.Context) (f suggestionFilters, ok bool) {
	f.mediaType = c.DefaultQuery("type", suggestionTypeAll)
	switch f.mediaType {
	case suggestionTypeAll, suggestionTypeMov, suggestionTypeTV:
	default:
		respondError(c, http.StatusBadRequest, "invalid_type", "invalid type: "+f.mediaType+" (expected all, movie or tv)")
		return f, false
	}

	if v := c.Query("recent"); v != "" {
		parsed, err := strconv.ParseBool(v)
		if err != nil {
			respondError(c, http.StatusBadRequest, "invalid_recent", "invalid recent: "+v+" (expected true or false)")
			return f, false
		}
		f.recentOnly = parsed
	}

	f.mode = c.DefaultQuery("mode", suggestionModeBest)
	switch f.mode {
	case suggestionModeBest, suggestionModeDiscoveries:
	default:
		respondError(c, http.StatusBadRequest, "invalid_mode", "invalid mode: "+f.mode+" (expected best or discoveries)")
		return f, false
	}

	// An empty genre or decade is the same as none.
	for _, v := range c.QueryArray("genre") {
		if genre := strings.TrimSpace(v); genre != "" {
			f.genres = append(f.genres, genre)
		}
	}
	for _, v := range c.QueryArray("decade") {
		if v == "" {
			continue
		}
		decade, err := strconv.Atoi(v)
		if err != nil || decade <= 0 || decade%10 != 0 {
			respondError(c, http.StatusBadRequest, "invalid_decade", "invalid decade: "+v+" (expected a year that is a multiple of 10, such as 1980)")
			return f, false
		}
		f.decades = append(f.decades, decade)
	}
	return f, true
}

// filterSuggestions applies the recent, genre and decade filters, keeping the
// ranking order. Several values of one filter widen it (any of them matches),
// while the filters narrow each other. A title with no known genre never matches
// a genre, and one with no known year never matches a decade.
func filterSuggestions(ranked []rankedTitle, f suggestionFilters, vocabulary genreVocabulary) []rankedTitle {
	if !f.recentOnly && len(f.genres) == 0 && len(f.decades) == 0 {
		return ranked
	}
	kept := make([]rankedTitle, 0, len(ranked))
	for _, r := range ranked {
		if f.recentOnly && !r.cand.Recent() {
			continue
		}
		if !matchesGenres(r.cand.Genres, f.genres, vocabulary) || !matchesDecades(r.cand.Year, f.decades) {
			continue
		}
		kept = append(kept, r)
	}
	return kept
}

// excludeHeldTitles drops the titles Radarr or Sonarr already hold, keeping the
// ranking order. A library that is not applied excludes nothing.
func excludeHeldTitles(ranked []rankedTitle, library arrLibResult) ([]rankedTitle, error) {
	exMovies, exTV, err := arrLibExclusions(library)
	if err != nil {
		return nil, err
	}
	kept := make([]rankedTitle, 0, len(ranked))
	for _, r := range ranked {
		excluded := exMovies
		if r.cand.MediaType == models.MediaTypeTV {
			excluded = exTV
		}
		if _, held := excluded[r.cand.TMDBID]; !held {
			kept = append(kept, r)
		}
	}
	return kept, nil
}

// loadSuggestionEntries loads the representative line of each ranked title of
// a page, through the existing item mapper, preserving the ranking order.
func loadSuggestionEntries(page []rankedTitle) ([]SuggestionEntry, error) {
	entries := make([]SuggestionEntry, 0, len(page))
	if len(page) == 0 {
		return entries, nil
	}

	ids := make([]uint, len(page))
	for i, r := range page {
		ids[i] = r.cand.LineID
	}
	var lines []models.ProcessedLine
	if err := database.Get().Preload("Movie").Preload("TVShow").Where("id IN ?", ids).Find(&lines).Error; err != nil {
		return nil, err
	}
	byID := make(map[uint]*models.ProcessedLine, len(lines))
	for i := range lines {
		byID[lines[i].ID] = &lines[i]
	}

	for _, r := range page {
		line, ok := byID[r.cand.LineID]
		if !ok {
			continue // removed since the candidate query
		}
		entries = append(entries, SuggestionEntry{
			Item:           toItemResponse(*line),
			MediaType:      r.cand.MediaType,
			TMDBID:         r.cand.TMDBID,
			Score:          r.score,
			Votes:          r.votes,
			WeightedRating: r.weight,
		})
	}
	return entries, nil
}
