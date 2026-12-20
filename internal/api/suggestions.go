package api

import (
	"math"
	"net/http"
	"sort"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glefebvre/stalkeer/internal/config"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/ratings"
)

const (
	suggestionTypeAll = "all"
	suggestionTypeTV  = "tv"
	suggestionTypeMov = "movie"
)

// defaultSuggestionsMax is the size of the ranking when `suggestions.max_results`
// is unset or invalid.
const defaultSuggestionsMax = 100

// suggestionsNow is the clock of the suggestions endpoint, replaceable in tests.
var suggestionsNow = time.Now

// suggestionsMaxResults returns how many best-ranked titles the endpoint
// exposes; replaceable in tests.
var suggestionsMaxResults = configuredSuggestionsMax

func configuredSuggestionsMax() int {
	if cfg := config.Get(); cfg != nil && cfg.Suggestions.MaxResults >= 1 {
		return cfg.Suggestions.MaxResults
	}
	return defaultSuggestionsMax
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
// processed but not owned, best weighted TMDB rating first. It reads stored
// data and, through a short-lived snapshot, the Radarr and Sonarr libraries to
// leave out titles they already hold. It never calls TMDB or MDBList, writes
// nothing and starts no scoring job.
func (s *Server) listSuggestions(c *gin.Context) {
	mediaType, recentOnly, ok := parseSuggestionFilters(c)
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
		if mediaType == suggestionTypeAll || mediaType == t {
			cov.Eligible += byType[t].eligible
			cov.Scored += byType[t].scored
		}
	}

	matching := make([]rankedTitle, 0, len(ranked))
	for _, r := range ranked {
		if mediaType != suggestionTypeAll && r.cand.MediaType != mediaType {
			continue
		}
		if recentOnly && !r.cand.Recent() {
			continue
		}
		matching = append(matching, r)
	}

	// Titles already held by Radarr or Sonarr are removed after ranking, so the
	// priors and the coverage above do not depend on whether a library could
	// be read. A library that is not available excludes nothing.
	library := s.arrLibLookup()
	matching, err = excludeHeldTitles(matching, library)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to resolve library exclusions")
		return
	}

	// The ranking is bounded after the filters and the exclusion: the page, `total` and
	// `total_pages` describe the best N titles only. The coverage above is not
	// affected by the cap.
	if limitMax := suggestionsMaxResults(); len(matching) > limitMax {
		matching = matching[:limitMax]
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
	})
}

// parseSuggestionFilters reads and validates the `type` and `recent` query
// parameters. It answers `400` itself and returns ok=false when one is invalid.
func parseSuggestionFilters(c *gin.Context) (mediaType string, recentOnly, ok bool) {
	mediaType = c.DefaultQuery("type", suggestionTypeAll)
	switch mediaType {
	case suggestionTypeAll, suggestionTypeMov, suggestionTypeTV:
	default:
		respondError(c, http.StatusBadRequest, "invalid_type", "invalid type: "+mediaType+" (expected all, movie or tv)")
		return "", false, false
	}

	if v := c.Query("recent"); v != "" {
		parsed, err := strconv.ParseBool(v)
		if err != nil {
			respondError(c, http.StatusBadRequest, "invalid_recent", "invalid recent: "+v+" (expected true or false)")
			return "", false, false
		}
		recentOnly = parsed
	}
	return mediaType, recentOnly, true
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
