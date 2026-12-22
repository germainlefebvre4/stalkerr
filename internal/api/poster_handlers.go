package api

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/models"
)

// tmdbPosterBaseURL is TMDB's image host at the size the UI shows posters.
const tmdbPosterBaseURL = "https://image.tmdb.org/t/p/w342"

// seriesPosterCacheControl lets the browser keep a resolved poster for a day.
const seriesPosterCacheControl = "private, max-age=86400"

// getSeriesPoster handles GET /api/v1/posters/series/:tvdbId by redirecting to
// the series' poster: the one stored locally, else the one TMDB knows. It backs
// an <img> source, so that a list is not held up by one TMDB lookup per series.
func (s *Server) getSeriesPoster(c *gin.Context) {
	tvdbID, err := strconv.Atoi(c.Param("tvdbId"))
	if err != nil || tvdbID <= 0 {
		respondError(c, http.StatusBadRequest, "invalid_request", "invalid tvdb id")
		return
	}

	var stored []string
	err = database.Get().Model(&models.TVShow{}).
		Where("tvdb_id = ? AND poster_path IS NOT NULL AND poster_path <> ''", tvdbID).
		Order("id").
		Limit(1).
		Pluck("poster_path", &stored).Error
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to look up the series poster")
		return
	}
	if len(stored) > 0 {
		redirectToPoster(c, stored[0])
		return
	}

	if s.tmdbClient == nil {
		respondError(c, http.StatusNotFound, "poster_not_found", "no poster for this series")
		return
	}

	show, err := s.tmdbClient.FindTVShowByTVDBID(c.Request.Context(), tvdbID)
	if err != nil {
		// The client has logged the cause.
		respondError(c, http.StatusBadGateway, "tmdb_unreachable", "failed to look up the series on TMDB")
		return
	}
	if show == nil || show.PosterPath == nil || *show.PosterPath == "" {
		respondError(c, http.StatusNotFound, "poster_not_found", "no poster for this series")
		return
	}
	redirectToPoster(c, *show.PosterPath)
}

func redirectToPoster(c *gin.Context, posterPath string) {
	c.Header("Cache-Control", seriesPosterCacheControl)
	c.Redirect(http.StatusFound, tmdbPosterBaseURL+posterPath)
}
