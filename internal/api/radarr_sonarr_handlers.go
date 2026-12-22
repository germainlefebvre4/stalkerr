package api

import (
	"context"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/external/radarr"
	"github.com/glefebvre/stalkeer/internal/external/sonarr"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/matcher"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/retry"
	"github.com/glefebvre/stalkeer/internal/settings"
)

// radarrSonarrDefaultPageSize/radarrSonarrMaxPageSize bound these endpoints' page
// size much tighter than the app's general defaultLimit/maxLimit: unlike a plain
// DB list, a Sonarr page fetches one extra live episode list per series, so an
// unbounded page size would fan out into an unbounded number of upstream calls.
const (
	radarrSonarrDefaultPageSize = 20
	radarrSonarrMaxPageSize     = 50
)

// arrListTimeout bounds each live Radarr/Sonarr call made by the monitoring
// view's handlers. It is much looser than existenceCheckTimeout (a single
// fail-fast lookup for force-download) because these handlers read whole
// catalogs from instances that can answer slowly. arrStatsTimeout is wider
// still since /stats shares one context across its Radarr and Sonarr phases.
// Both must stay below the HTTP server's WriteTimeout (see Server.Run).
const (
	arrListTimeout  = 30 * time.Second
	arrStatsTimeout = 60 * time.Second
)

// RadarrMovieListItem is one row of the Radarr monitoring list.
type RadarrMovieListItem struct {
	RadarrID        int    `json:"radarr_id"`
	Title           string `json:"title"`
	Year            int    `json:"year"`
	Monitored       bool   `json:"monitored"`
	FileState       string `json:"file_state"`
	Matched         bool   `json:"matched"`
	MovieID         *uint  `json:"movie_id,omitempty"`
	OccurrenceCount int    `json:"occurrence_count"`
	// PosterPath is a TMDB poster: the matched local movie's, else the one
	// Radarr reports; absent when neither gives one.
	PosterPath *string `json:"poster_path,omitempty"`
}

// SonarrSeriesListItem is one row of the Sonarr monitoring list, aggregated per series.
type SonarrSeriesListItem struct {
	SonarrID         int    `json:"sonarr_id"`
	TvdbID           int    `json:"tvdb_id,omitempty"`
	Title            string `json:"title"`
	Year             int    `json:"year"`
	Monitored        bool   `json:"monitored"`
	FileState        string `json:"file_state"`
	EpisodeFileCount int    `json:"episode_file_count"`
	EpisodeCount     int    `json:"episode_count"`
	MatchedCount     int    `json:"matched_count"`
	MonitoredCount   int    `json:"monitored_count"`
	OccurrenceCount  int    `json:"occurrence_count"`
	// PosterPath is the series' TMDB poster, from a matched monitored episode;
	// absent when none is matched or none has one.
	PosterPath *string `json:"poster_path,omitempty"`
}

// matchStatusFilter parses the "matched"/"no_match" match-status filter query
// parameter shared by the Radarr and Sonarr listing endpoints. Any other value
// (including absent/empty) is treated as no filter.
func matchStatusFilter(c *gin.Context) string {
	switch v := strings.TrimSpace(c.Query("filter")); v {
	case "matched", "no_match":
		return v
	default:
		return ""
	}
}

// File states exposed as the "Fichier" axis, independent of the monitored flag.
const (
	fileStateDownloaded = "downloaded"
	fileStatePartial    = "partial"
	fileStateNone       = "none"
)

// movieFileState is the file state of a movie or an episode, which have at
// most one file: downloaded or none, never partial.
func movieFileState(hasFile bool) string {
	if hasFile {
		return fileStateDownloaded
	}
	return fileStateNone
}

// seriesFileState derives a series' file state from its downloaded episode
// count and its aired episode count (unaired episodes never count against a
// series). No aired episode reads none; more files than aired episodes
// (files kept for unmonitored episodes) reads downloaded.
func seriesFileState(fileCount, airedCount int) string {
	switch {
	case airedCount <= 0 || fileCount <= 0:
		return fileStateNone
	case fileCount >= airedCount:
		return fileStateDownloaded
	default:
		return fileStatePartial
	}
}

// statusFilterSet parses the repeatable "status" query parameter shared by the
// Radarr movie and Sonarr series listing endpoints into a set of accepted
// Suivi values (monitored/unmonitored). Values combine as OR. An absent
// parameter, or one with no recognized value (including the retired
// "missing"), defaults to {"monitored"}, preserving the pre-status-filter
// default of monitored-only results.
func statusFilterSet(c *gin.Context) map[string]bool {
	set := make(map[string]bool, 2)
	for _, v := range c.QueryArray("status") {
		switch v {
		case "monitored", "unmonitored":
			set[v] = true
		}
	}
	if len(set) == 0 {
		set["monitored"] = true
	}
	return set
}

// fileFilterSet parses the repeatable "file" query parameter into a set of
// accepted file states (downloaded/partial/none). Unrecognized values are
// ignored; an empty set means no file-state restriction.
func fileFilterSet(c *gin.Context) map[string]bool {
	set := make(map[string]bool, 3)
	for _, v := range c.QueryArray("file") {
		switch v {
		case fileStateDownloaded, fileStatePartial, fileStateNone:
			set[v] = true
		}
	}
	return set
}

// matchesStatusFilter reports whether an entry's monitored flag satisfies the
// status filter set (logical OR across values).
func matchesStatusFilter(statuses map[string]bool, monitored bool) bool {
	if monitored {
		return statuses["monitored"]
	}
	return statuses["unmonitored"]
}

// matchesFileFilter reports whether a file state satisfies the file filter set
// (logical OR across values); an empty set matches everything.
func matchesFileFilter(files map[string]bool, state string) bool {
	return len(files) == 0 || files[state]
}

// OccurrenceResponse is one playlist occurrence, regardless of pipeline state.
type OccurrenceResponse struct {
	ID         uint    `json:"id"`
	Resolution *string `json:"resolution,omitempty"`
	State      string  `json:"state"`
}

// RadarrMovieMatchesResponse is the sidepanel detail for a single Radarr movie.
// Movie presents it, from the playlist when matched and from TMDB otherwise.
type RadarrMovieMatchesResponse struct {
	Matched     bool                 `json:"matched"`
	Movie       *MovieResponse       `json:"movie,omitempty"`
	Occurrences []OccurrenceResponse `json:"occurrences"`
}

// SonarrSeriesEpisodeItem is one monitored episode's match detail, underlying a
// series' aggregate ratio in the list view.
type SonarrSeriesEpisodeItem struct {
	Season      int                  `json:"season"`
	Episode     int                  `json:"episode"`
	Monitored   bool                 `json:"monitored"`
	FileState   string               `json:"file_state"`
	Matched     bool                 `json:"matched"`
	Occurrences []OccurrenceResponse `json:"occurrences"`
}

// SonarrSeriesEpisodesResponse is the sidepanel detail for a single Sonarr series.
type SonarrSeriesEpisodesResponse struct {
	// TVShow presents the series, from one of its matched episodes, or from TMDB
	// when none is matched.
	TVShow   *TVShowResponse           `json:"tvshow,omitempty"`
	Episodes []SonarrSeriesEpisodeItem `json:"episodes"`
}

// listRadarrMonitoredMovies handles GET /api/v1/radarr/movies?limit&offset&filter&search&status.
// Pagination happens before matching: the full Radarr movie list is fetched once,
// filtered by the requested Suivi `status` and Fichier `file` filters
// (monitored-only and unrestricted when omitted, see statusFilterSet and
// fileFilterSet) and sorted, then only the requested page's movies
// are matched against the local playlist database. When an optional match-status
// `filter` (matched/no_match) is supplied, match status is instead computed for
// the entire monitored (post-search) list before filtering and paginating, so the
// filtered total and page are accurate - this is local-DB-only and cheap, mirroring
// what the /stats endpoint already does. See
// openspec/changes/radarr-sonarr-monitoring-view and
// openspec/changes/radarr-sonarr-match-filters-and-counts.
func (s *Server) listRadarrMonitoredMovies(c *gin.Context) {
	cfg := settings.Effective()
	if cfg.Radarr.URL == "" || cfg.Radarr.APIKey == "" {
		respondError(c, http.StatusServiceUnavailable, "radarr_not_configured", "Radarr is not configured")
		return
	}

	limit, offset := parsePaginationBounded(c, radarrSonarrDefaultPageSize, radarrSonarrMaxPageSize)

	if s.availability.radarr.blocks(cfg.Radarr.URL, cfg.Radarr.APIKey, "movie list") {
		respondError(c, http.StatusBadGateway, "radarr_unreachable", "failed to reach Radarr")
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), arrListTimeout)
	defer cancel()

	client := radarr.New(radarr.Config{
		BaseURL:     cfg.Radarr.URL,
		APIKey:      cfg.Radarr.APIKey,
		Timeout:     arrListTimeout,
		RetryConfig: retry.Config{MaxAttempts: 1},
		Breaker:     s.radarrBreaker,
	})

	allMovies, err := client.GetAllMovies(ctx)
	if err != nil {
		logger.AppLogger().WithFields(map[string]interface{}{
			"error": err,
		}).Warn("radarr monitoring list: failed to fetch movies")
		respondError(c, http.StatusBadGateway, "radarr_unreachable", "failed to reach Radarr")
		return
	}

	search := strings.ToLower(strings.TrimSpace(c.Query("search")))
	statuses := statusFilterSet(c)
	files := fileFilterSet(c)

	catalog := make([]radarr.Movie, 0, len(allMovies))
	for _, m := range allMovies {
		if !matchesStatusFilter(statuses, m.Monitored) || !matchesFileFilter(files, movieFileState(m.HasFile)) {
			continue
		}
		if search != "" && !strings.Contains(strings.ToLower(m.Title), search) {
			continue
		}
		catalog = append(catalog, m)
	}
	sort.Slice(catalog, func(i, j int) bool {
		return strings.ToLower(catalog[i].Title) < strings.ToLower(catalog[j].Title)
	})

	db := database.Get()
	filter := matchStatusFilter(c)

	var total int
	var pageMovies []radarr.Movie
	var matches map[int]matcher.MovieMatchResult

	if filter != "" {
		allMatches, err := matcher.MatchMoviesBatch(db, catalog)
		if err != nil {
			respondError(c, http.StatusInternalServerError, "database_error", "failed to compute playlist match status")
			return
		}

		filtered := make([]radarr.Movie, 0, len(catalog))
		for _, m := range catalog {
			matched := allMatches[m.ID].Matched
			if (filter == "matched" && matched) || (filter == "no_match" && !matched) {
				filtered = append(filtered, m)
			}
		}

		total = len(filtered)
		pageMovies = sliceRadarrMoviesPage(filtered, offset, limit)
		matches = allMatches
	} else {
		total = len(catalog)
		pageMovies = sliceRadarrMoviesPage(catalog, offset, limit)

		pageMatches, err := matcher.MatchMoviesBatch(db, pageMovies)
		if err != nil {
			respondError(c, http.StatusInternalServerError, "database_error", "failed to compute playlist match status")
			return
		}
		matches = pageMatches
	}

	matchedMovieIDs := make([]uint, 0, len(pageMovies))
	for _, m := range pageMovies {
		result := matches[m.ID]
		if result.Matched && result.Movie != nil {
			matchedMovieIDs = append(matchedMovieIDs, result.Movie.ID)
		}
	}
	occurrenceCounts, err := matcher.CountMovieOccurrencesBatch(db, matchedMovieIDs)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to compute playlist occurrence counts")
		return
	}

	items := make([]RadarrMovieListItem, len(pageMovies))
	for i, m := range pageMovies {
		result := matches[m.ID]
		item := RadarrMovieListItem{
			RadarrID:  m.ID,
			Title:     m.Title,
			Year:      m.Year,
			Monitored: m.Monitored,
			FileState: movieFileState(m.HasFile),
			Matched:   result.Matched,
		}
		if result.Matched && result.Movie != nil {
			movieID := result.Movie.ID
			item.MovieID = &movieID
			item.OccurrenceCount = occurrenceCounts[movieID]
		}
		item.PosterPath = moviePosterPath(result, m)
		items[i] = item
	}

	c.JSON(http.StatusOK, PaginatedResponse{
		Data:       items,
		Total:      int64(total),
		Limit:      limit,
		Offset:     offset,
		TotalPages: totalPagesFor(total, limit),
	})
}

// moviePosterPath prefers the matched local movie's poster, which follows the
// configured TMDB language and manual associations, over Radarr's.
func moviePosterPath(match matcher.MovieMatchResult, movie radarr.Movie) *string {
	if match.Matched && match.Movie != nil && match.Movie.PosterPath != nil && *match.Movie.PosterPath != "" {
		return match.Movie.PosterPath
	}
	if posterPath := movie.TMDBPosterPath(); posterPath != "" {
		return &posterPath
	}
	return nil
}

// listSonarrMonitoredSeries handles GET /api/v1/sonarr/series?limit&offset&filter&search&refresh&status.
// Pagination happens before the per-series episode fetch/matching: the full
// series catalog is fetched once, filtered by the requested Suivi `status` and
// Fichier `file` filters (monitored-only and unrestricted when omitted) and sorted, then
// only the requested page's series get their monitored episodes fetched from
// Sonarr (concurrently, bounded by the page size) and matched against the
// local playlist database.
//
// When an optional match-status `filter` (matched/no_match) is supplied, every
// monitored (post-search) series' matched status is instead resolved via the
// Sonarr match-status cache (populating it on a miss) before filtering and
// paginating, avoiding a full per-series episode fan-out on every filtered
// request. A truthy `refresh` query parameter (set by the Séries section's
// manual refresh action) clears that cache first. See
// openspec/changes/radarr-sonarr-match-filters-and-counts.
func (s *Server) listSonarrMonitoredSeries(c *gin.Context) {
	cfg := settings.Effective()
	if cfg.Sonarr.URL == "" || cfg.Sonarr.APIKey == "" {
		respondError(c, http.StatusServiceUnavailable, "sonarr_not_configured", "Sonarr is not configured")
		return
	}

	if refresh, _ := strconv.ParseBool(c.Query("refresh")); refresh {
		sonarrMatchCache.clear()
	}

	limit, offset := parsePaginationBounded(c, radarrSonarrDefaultPageSize, radarrSonarrMaxPageSize)
	filter := matchStatusFilter(c)

	if s.availability.sonarr.blocks(cfg.Sonarr.URL, cfg.Sonarr.APIKey, "series list") {
		respondError(c, http.StatusBadGateway, "sonarr_unreachable", "failed to reach Sonarr")
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), arrListTimeout)
	defer cancel()

	client := sonarr.New(sonarr.Config{
		BaseURL:     cfg.Sonarr.URL,
		APIKey:      cfg.Sonarr.APIKey,
		Timeout:     arrListTimeout,
		RetryConfig: retry.Config{MaxAttempts: 1},
		Breaker:     s.sonarrBreaker,
	})

	allSeries, err := client.GetAllSeries(ctx)
	if err != nil {
		logger.AppLogger().WithFields(map[string]interface{}{
			"error": err,
		}).Warn("sonarr monitoring list: failed to fetch series")
		respondError(c, http.StatusBadGateway, "sonarr_unreachable", "failed to reach Sonarr")
		return
	}

	search := strings.ToLower(strings.TrimSpace(c.Query("search")))
	suiviStatuses := statusFilterSet(c)
	fileStates := fileFilterSet(c)
	{
		filtered := make([]sonarr.Series, 0, len(allSeries))
		for _, s := range allSeries {
			if !matchesStatusFilter(suiviStatuses, s.Monitored) ||
				!matchesFileFilter(fileStates, seriesFileState(s.EpisodeFileCount, s.EpisodeCount)) {
				continue
			}
			if search != "" && !strings.Contains(strings.ToLower(s.Title), search) {
				continue
			}
			filtered = append(filtered, s)
		}
		allSeries = filtered
	}

	sort.Slice(allSeries, func(i, j int) bool {
		return strings.ToLower(allSeries[i].Title) < strings.ToLower(allSeries[j].Title)
	})

	db := database.Get()

	var total int
	var pageSeries []sonarr.Series

	if filter != "" {
		type statusResult struct {
			matched bool
			err     error
		}
		statuses := make([]statusResult, len(allSeries))
		var wg sync.WaitGroup
		for i, series := range allSeries {
			wg.Add(1)
			go func(i int, series sonarr.Series) {
				defer wg.Done()
				matched, err := sonarrMatchCache.matchedStatus(ctx, client, db, series)
				statuses[i] = statusResult{matched: matched, err: err}
			}(i, series)
		}
		wg.Wait()

		filtered := make([]sonarr.Series, 0, len(allSeries))
		for i, series := range allSeries {
			if statuses[i].err != nil {
				respondError(c, http.StatusBadGateway, "sonarr_unreachable", "failed to fetch episodes from Sonarr for one or more series")
				return
			}
			matched := statuses[i].matched
			if (filter == "matched" && matched) || (filter == "no_match" && !matched) {
				filtered = append(filtered, series)
			}
		}

		total = len(filtered)
		pageSeries = sliceSonarrSeriesPage(filtered, offset, limit)
	} else {
		total = len(allSeries)
		pageSeries = sliceSonarrSeriesPage(allSeries, offset, limit)
	}

	type detailResult struct {
		details []matcher.SeriesEpisodeMatch
		err     error
	}
	details := make([]detailResult, len(pageSeries))

	var wg sync.WaitGroup
	for i, series := range pageSeries {
		wg.Add(1)
		go func(i int, series sonarr.Series) {
			defer wg.Done()

			episodes, err := client.GetEpisodesBySeriesID(ctx, series.ID)
			if err != nil {
				details[i].err = err
				return
			}

			var monitoredEpisodes []matcher.SeasonEpisode
			for _, ep := range episodes {
				if ep.Monitored {
					monitoredEpisodes = append(monitoredEpisodes, matcher.SeasonEpisode{
						Season:  ep.SeasonNumber,
						Episode: ep.EpisodeNumber,
					})
				}
			}

			result, err := matcher.MatchSeriesEpisodesDetail(db, series.TvdbID, monitoredEpisodes)
			if err != nil {
				details[i].err = err
				return
			}
			details[i].details = result
		}(i, series)
	}
	wg.Wait()

	items := make([]SonarrSeriesListItem, len(pageSeries))
	for i, series := range pageSeries {
		if details[i].err != nil {
			respondError(c, http.StatusBadGateway, "sonarr_unreachable", "failed to fetch episodes from Sonarr for one or more series")
			return
		}

		matchedCount := 0
		occurrenceCount := 0
		for _, ep := range details[i].details {
			if ep.Matched {
				matchedCount++
				occurrenceCount += len(ep.Occurrences)
			}
		}

		items[i] = SonarrSeriesListItem{
			SonarrID:         series.ID,
			TvdbID:           series.TvdbID,
			Title:            series.Title,
			Year:             series.Year,
			Monitored:        series.Monitored,
			FileState:        seriesFileState(series.EpisodeFileCount, series.EpisodeCount),
			EpisodeFileCount: series.EpisodeFileCount,
			EpisodeCount:     series.EpisodeCount,
			MatchedCount:     matchedCount,
			MonitoredCount:   len(details[i].details),
			OccurrenceCount:  occurrenceCount,
		}
		if tvshow := presentingEpisode(details[i].details); tvshow != nil {
			items[i].PosterPath = tvshow.PosterPath
		}
	}

	c.JSON(http.StatusOK, PaginatedResponse{
		Data:       items,
		Total:      int64(total),
		Limit:      limit,
		Offset:     offset,
		TotalPages: totalPagesFor(total, limit),
	})
}

// RadarrSonarrStatsResponse is the full-catalog monitoring summary for the
// Résumé sub-tab. Each service is reported independently: if one upstream is
// unreachable or unconfigured, its counts are left nil and its *_error field
// explains why, while the other service's counts are still returned normally.
type RadarrSonarrStatsResponse struct {
	RadarrMonitored *int   `json:"radarr_monitored"`
	RadarrMatched   *int   `json:"radarr_matched"`
	RadarrError     string `json:"radarr_error,omitempty"`
	SonarrMonitored *int   `json:"sonarr_monitored"`
	SonarrMatched   *int   `json:"sonarr_matched"`
	SonarrError     string `json:"sonarr_error,omitempty"`
}

// listRadarrSonarrStats handles GET /api/v1/radarr-sonarr/stats, reporting
// full-catalog Radarr and Sonarr matched/unmatched counts for the Résumé
// sub-tab. The Radarr matched count is computed over the entire monitored
// list in a single batch: Radarr matching only touches the local DB, so this
// is one query, not an upstream fan-out. The Sonarr monitored total itself
// still never triggers per-series Sonarr calls, but the Sonarr matched count
// resolves each monitored series' status via sonarrMatchCache (concurrently,
// populating the cache on a miss), so a cold cache pays a one-time full
// fan-out while a warm cache costs nothing extra (see
// radarr-sonarr-monitoring-api spec).
func (s *Server) listRadarrSonarrStats(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), arrStatsTimeout)
	defer cancel()

	cfg := settings.Effective()
	resp := RadarrSonarrStatsResponse{}

	if cfg.Radarr.URL == "" || cfg.Radarr.APIKey == "" {
		resp.RadarrError = "radarr_not_configured"
	} else if s.availability.radarr.blocks(cfg.Radarr.URL, cfg.Radarr.APIKey, "monitoring stats") {
		resp.RadarrError = "radarr_unreachable"
	} else {
		radarrClient := radarr.New(radarr.Config{
			BaseURL:     cfg.Radarr.URL,
			APIKey:      cfg.Radarr.APIKey,
			Timeout:     arrListTimeout,
			RetryConfig: retry.Config{MaxAttempts: 1},
			Breaker:     s.radarrBreaker,
		})

		if allMovies, err := radarrClient.GetAllMovies(ctx); err != nil {
			resp.RadarrError = "radarr_unreachable"
		} else {
			monitored := make([]radarr.Movie, 0, len(allMovies))
			for _, m := range allMovies {
				if m.Monitored {
					monitored = append(monitored, m)
				}
			}

			db := database.Get()
			matches, err := matcher.MatchMoviesBatch(db, monitored)
			if err != nil {
				resp.RadarrError = "database_error"
			} else {
				matchedCount := 0
				for _, m := range monitored {
					if matches[m.ID].Matched {
						matchedCount++
					}
				}
				monitoredCount := len(monitored)
				resp.RadarrMonitored = &monitoredCount
				resp.RadarrMatched = &matchedCount
			}
		}
	}

	if cfg.Sonarr.URL == "" || cfg.Sonarr.APIKey == "" {
		resp.SonarrError = "sonarr_not_configured"
	} else if s.availability.sonarr.blocks(cfg.Sonarr.URL, cfg.Sonarr.APIKey, "monitoring stats") {
		resp.SonarrError = "sonarr_unreachable"
	} else {
		sonarrClient := sonarr.New(sonarr.Config{
			BaseURL:     cfg.Sonarr.URL,
			APIKey:      cfg.Sonarr.APIKey,
			Timeout:     arrListTimeout,
			RetryConfig: retry.Config{MaxAttempts: 1},
			Breaker:     s.sonarrBreaker,
		})

		if allSeries, err := sonarrClient.GetAllMonitoredSeries(ctx); err != nil {
			resp.SonarrError = "sonarr_unreachable"
		} else {
			db := database.Get()

			type statusResult struct {
				matched bool
				err     error
			}
			statuses := make([]statusResult, len(allSeries))
			var wg sync.WaitGroup
			for i, series := range allSeries {
				wg.Add(1)
				go func(i int, series sonarr.Series) {
					defer wg.Done()
					matched, err := sonarrMatchCache.matchedStatus(ctx, sonarrClient, db, series)
					statuses[i] = statusResult{matched: matched, err: err}
				}(i, series)
			}
			wg.Wait()

			matchedCount := 0
			failed := false
			for _, st := range statuses {
				if st.err != nil {
					failed = true
					break
				}
				if st.matched {
					matchedCount++
				}
			}

			if failed {
				resp.SonarrError = "sonarr_unreachable"
			} else {
				monitoredCount := len(allSeries)
				resp.SonarrMonitored = &monitoredCount
				resp.SonarrMatched = &matchedCount
			}
		}
	}

	c.JSON(http.StatusOK, resp)
}

// getRadarrMovieMatches handles GET /api/v1/radarr/movies/:id/matches, returning
// the matched local Movie metadata (if any) and its full playlist occurrence list,
// regardless of pipeline state.
func (s *Server) getRadarrMovieMatches(c *gin.Context) {
	cfg := settings.Effective()
	if cfg.Radarr.URL == "" || cfg.Radarr.APIKey == "" {
		respondError(c, http.StatusServiceUnavailable, "radarr_not_configured", "Radarr is not configured")
		return
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		respondError(c, http.StatusBadRequest, "invalid_request", "invalid radarr movie id")
		return
	}

	if s.availability.radarr.blocks(cfg.Radarr.URL, cfg.Radarr.APIKey, "movie detail") {
		respondError(c, http.StatusBadGateway, "radarr_unreachable", "failed to reach Radarr")
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), arrListTimeout)
	defer cancel()

	client := radarr.New(radarr.Config{
		BaseURL:     cfg.Radarr.URL,
		APIKey:      cfg.Radarr.APIKey,
		Timeout:     arrListTimeout,
		RetryConfig: retry.Config{MaxAttempts: 1},
		Breaker:     s.radarrBreaker,
	})

	movie, err := client.GetMovieDetails(ctx, id)
	if err != nil {
		respondError(c, http.StatusBadGateway, "radarr_unreachable", "failed to reach Radarr")
		return
	}

	db := database.Get()
	matches, err := matcher.MatchMoviesBatch(db, []radarr.Movie{*movie})
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to compute playlist match status")
		return
	}

	result := matches[movie.ID]
	response := RadarrMovieMatchesResponse{Matched: result.Matched, Occurrences: []OccurrenceResponse{}}
	if !result.Matched {
		response.Movie = s.presentRadarrMovie(c.Request.Context(), *movie)
	}
	if result.Matched && result.Movie != nil {
		movieResp := toMovieResponse(*result.Movie)
		response.Movie = &movieResp

		occurrences, err := matcher.FindAllMovieOccurrences(db, result.Movie.ID)
		if err != nil {
			respondError(c, http.StatusInternalServerError, "database_error", "failed to fetch playlist occurrences")
			return
		}
		response.Occurrences = toOccurrenceResponses(occurrences)
	}

	c.JSON(http.StatusOK, response)
}

// getSonarrSeriesEpisodes handles GET /api/v1/sonarr/series/:id/episodes,
// returning per-monitored-episode match detail underlying a series' aggregate
// ratio in the list view.
func (s *Server) getSonarrSeriesEpisodes(c *gin.Context) {
	cfg := settings.Effective()
	if cfg.Sonarr.URL == "" || cfg.Sonarr.APIKey == "" {
		respondError(c, http.StatusServiceUnavailable, "sonarr_not_configured", "Sonarr is not configured")
		return
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		respondError(c, http.StatusBadRequest, "invalid_request", "invalid sonarr series id")
		return
	}

	if s.availability.sonarr.blocks(cfg.Sonarr.URL, cfg.Sonarr.APIKey, "series episodes") {
		respondError(c, http.StatusBadGateway, "sonarr_unreachable", "failed to reach Sonarr")
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), arrListTimeout)
	defer cancel()

	client := sonarr.New(sonarr.Config{
		BaseURL:     cfg.Sonarr.URL,
		APIKey:      cfg.Sonarr.APIKey,
		Timeout:     arrListTimeout,
		RetryConfig: retry.Config{MaxAttempts: 1},
		Breaker:     s.sonarrBreaker,
	})

	series, err := client.GetSeriesDetails(ctx, id)
	if err != nil {
		respondError(c, http.StatusBadGateway, "sonarr_unreachable", "failed to reach Sonarr")
		return
	}

	episodes, err := client.GetEpisodesBySeriesID(ctx, series.ID)
	if err != nil {
		respondError(c, http.StatusBadGateway, "sonarr_unreachable", "failed to fetch episodes from Sonarr")
		return
	}

	type seasonEpisode struct {
		season  int
		episode int
	}

	var monitored []matcher.SeasonEpisode
	episodeByNumber := make(map[seasonEpisode]sonarr.Episode, len(episodes))
	for _, ep := range episodes {
		episodeByNumber[seasonEpisode{ep.SeasonNumber, ep.EpisodeNumber}] = ep
		if ep.Monitored {
			monitored = append(monitored, matcher.SeasonEpisode{Season: ep.SeasonNumber, Episode: ep.EpisodeNumber})
		}
	}

	db := database.Get()
	details, err := matcher.MatchSeriesEpisodesDetail(db, series.TvdbID, monitored)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to compute episode match status")
		return
	}

	items := make([]SonarrSeriesEpisodeItem, len(details))
	for i, d := range details {
		ep := episodeByNumber[seasonEpisode{d.Season, d.Episode}]
		item := SonarrSeriesEpisodeItem{
			Season:      d.Season,
			Episode:     d.Episode,
			Monitored:   ep.Monitored,
			FileState:   movieFileState(ep.HasFile),
			Matched:     d.Matched,
			Occurrences: []OccurrenceResponse{},
		}
		if d.Matched {
			item.Occurrences = toOccurrenceResponses(d.Occurrences)
		}
		items[i] = item
	}

	tvshow := presentingEpisode(details)
	if tvshow == nil {
		tvshow = s.presentSonarrSeries(c.Request.Context(), *series)
	}

	c.JSON(http.StatusOK, SonarrSeriesEpisodesResponse{TVShow: tvshow, Episodes: items})
}

// presentingEpisode picks the matched episode that presents its series: the
// first one with a poster, otherwise the first one.
func presentingEpisode(details []matcher.SeriesEpisodeMatch) *TVShowResponse {
	var chosen *models.TVShow
	for _, d := range details {
		if d.TVShow == nil {
			continue
		}
		if chosen == nil {
			chosen = d.TVShow
		}
		if d.TVShow.PosterPath != nil {
			chosen = d.TVShow
			break
		}
	}
	if chosen == nil {
		return nil
	}
	response := toTVShowResponse(*chosen)
	return &response
}

// parsePaginationBounded is parsePagination with caller-supplied default/max
// bounds, for endpoints (like the Radarr/Sonarr monitoring lists) whose page cost
// is far higher per-item than a plain DB list.
func parsePaginationBounded(c *gin.Context, defaultLimit, maxLimit int) (limit, offset int) {
	limit = defaultLimit
	offset = 0

	if limitStr := c.Query("limit"); limitStr != "" {
		if l, err := strconv.Atoi(limitStr); err == nil && l > 0 {
			limit = l
			if limit > maxLimit {
				limit = maxLimit
			}
		}
	}

	if offsetStr := c.Query("offset"); offsetStr != "" {
		if o, err := strconv.Atoi(offsetStr); err == nil && o >= 0 {
			offset = o
		}
	}

	return limit, offset
}

func totalPagesFor(total, limit int) int {
	if limit <= 0 {
		return 0
	}
	return int(math.Ceil(float64(total) / float64(limit)))
}

func sliceRadarrMoviesPage(movies []radarr.Movie, offset, limit int) []radarr.Movie {
	if offset >= len(movies) {
		return []radarr.Movie{}
	}
	end := offset + limit
	if end > len(movies) {
		end = len(movies)
	}
	return movies[offset:end]
}

func sliceSonarrSeriesPage(series []sonarr.Series, offset, limit int) []sonarr.Series {
	if offset >= len(series) {
		return []sonarr.Series{}
	}
	end := offset + limit
	if end > len(series) {
		end = len(series)
	}
	return series[offset:end]
}

func toOccurrenceResponses(lines []models.ProcessedLine) []OccurrenceResponse {
	responses := make([]OccurrenceResponse, len(lines))
	for i, line := range lines {
		responses[i] = OccurrenceResponse{
			ID:         line.ID,
			Resolution: line.Resolution,
			State:      string(line.State),
		}
	}
	return responses
}
