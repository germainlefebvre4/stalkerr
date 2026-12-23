package api

import (
	"fmt"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/external/mdblist"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/ratings"
	"gorm.io/gorm"
)

// getTitleRatings is getItemRatings for a title the playlist holds no item of,
// named by its media type (movie or tv) and TMDB id.
func (s *Server) getTitleRatings(c *gin.Context) {
	mediaType := c.Param("media_type")
	if mediaType != models.MediaTypeMovie && mediaType != models.MediaTypeTV {
		respondError(c, http.StatusBadRequest, "invalid_media_type", "invalid media_type: "+mediaType+" (expected movie or tv)")
		return
	}
	tmdbID, err := strconv.Atoi(c.Param("tmdb_id"))
	if err != nil || tmdbID <= 0 {
		respondError(c, http.StatusBadRequest, "invalid_tmdb_id", "invalid tmdb_id: expected a positive integer")
		return
	}

	c.JSON(http.StatusOK, toItemRatingsResponse(s.ratings.Get(mediaType, tmdbID)))
}

// toItemRatingsResponse maps a service result to the API shape. The
// Rotten Tomatoes link is built here as fixed origin + validated relative
// path, so no upstream text can ever change the link's host.
func toItemRatingsResponse(res ratings.Result) ItemRatingsResponse {
	out := ItemRatingsResponse{RottenTomatoesStatus: string(res.RTStatus)}
	if out.RottenTomatoesStatus == "" {
		out.RottenTomatoesStatus = string(ratings.StatusOK)
	}

	if res.TMDB != nil {
		out.TMDB = &RatingScoreResponse{Score: res.TMDB.Percent, Votes: res.TMDB.Votes}
	}

	if res.IMDb != nil {
		out.IMDb = &RatingScoreResponse{Score: res.IMDb.Percent, Votes: res.IMDb.Votes}
	}

	if res.Tomatometer != nil || res.Popcornmeter != nil {
		rt := &RottenTomatoesResponse{}
		if res.Tomatometer != nil {
			rt.Tomatometer = &TomatometerResponse{
				Score: res.Tomatometer.Percent,
				Votes: res.Tomatometer.Votes,
				Fresh: res.TomatometerFresh,
			}
		}
		if res.Popcornmeter != nil {
			rt.Popcornmeter = &RatingScoreResponse{Score: res.Popcornmeter.Percent, Votes: res.Popcornmeter.Votes}
		}
		if path, ok := mdblist.SafeRelativePath(&res.RTPath); ok {
			rt.URL = rottenTomatoesOrigin + path
		}
		out.RottenTomatoes = rt
	}
	return out
}

// getItemRatings returns the TMDB user score and the Rotten Tomatoes critic
// and audience scores of the movie or TV show an item is matched to. Ratings
// belong to the title, not the item: all episodes of a series resolve to the
// same cache entry. Upstream problems never fail the request; the affected
// score is simply omitted.
func (s *Server) getItemRatings(c *gin.Context) {
	db := database.Get()
	id := c.Param("id")

	var item models.ProcessedLine
	if err := db.Preload("Movie").Preload("TVShow").First(&item, id).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			respondError(c, http.StatusNotFound, "not_found", fmt.Sprintf("item with id %s not found", id))
			return
		}
		respondError(c, http.StatusInternalServerError, "database_error", "failed to fetch item")
		return
	}

	var mediaType string
	var tmdbID int
	switch {
	case item.Movie != nil:
		mediaType, tmdbID = models.MediaTypeMovie, item.Movie.TMDBID
	case item.TVShow != nil:
		mediaType, tmdbID = models.MediaTypeTV, item.TVShow.TMDBID
	}
	if mediaType == "" || tmdbID <= 0 {
		respondError(c, http.StatusNotFound, "not_matched", fmt.Sprintf("item %s is not matched to a movie or TV show", id))
		return
	}

	c.JSON(http.StatusOK, toItemRatingsResponse(s.ratings.Get(mediaType, tmdbID)))
}
