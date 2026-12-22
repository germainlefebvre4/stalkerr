package api

import (
	"math"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// dismissRequest is the body of POST /api/v1/suggestions/dismissals.
type dismissRequest struct {
	MediaType string `json:"media_type"`
	TMDBID    int    `json:"tmdb_id"`
}

// validDismissalType reports whether t is a media type a dismissal can carry.
func validDismissalType(t string) bool {
	return t == models.MediaTypeMovie || t == models.MediaTypeTV
}

// dismissSuggestion serves POST /api/v1/suggestions/dismissals: it records a
// title as "not interested". It answers 201 the first time and 200 when the
// title was already dismissed, in which case the original time is kept. It only
// writes the dismissal row: no playlist item, movie or TV show is touched and no
// upstream service is called.
func (s *Server) dismissSuggestion(c *gin.Context) {
	var req dismissRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "invalid_request", "invalid request body: expected media_type and tmdb_id")
		return
	}
	if !validDismissalType(req.MediaType) {
		respondError(c, http.StatusBadRequest, "invalid_media_type", "invalid media_type: "+req.MediaType+" (expected movie or tv)")
		return
	}
	if req.TMDBID <= 0 {
		respondError(c, http.StatusBadRequest, "invalid_tmdb_id", "invalid tmdb_id: expected a positive integer")
		return
	}

	db := database.Get()
	row := models.SuggestionDismissal{MediaType: req.MediaType, TMDBID: req.TMDBID, DismissedAt: suggestionsNow().UTC()}
	// An insert that does nothing on conflict keeps the original time and is
	// safe under a double click or two concurrent requests.
	res := db.Clauses(clause.OnConflict{DoNothing: true}).Create(&row)
	if res.Error != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to dismiss the title")
		return
	}

	status := http.StatusCreated
	if res.RowsAffected == 0 {
		status = http.StatusOK
		if err := db.Where("media_type = ? AND tmdb_id = ?", req.MediaType, req.TMDBID).First(&row).Error; err != nil {
			respondError(c, http.StatusInternalServerError, "database_error", "failed to read the dismissal")
			return
		}
	}
	c.JSON(status, DismissalResponse{MediaType: row.MediaType, TMDBID: row.TMDBID, DismissedAt: row.DismissedAt.UTC()})
}

// dismissedRow is one dismissal with the title resolved from the stored movie
// or TV show, when there is one.
type dismissedRow struct {
	MediaType   string    `gorm:"column:media_type"`
	TMDBID      int       `gorm:"column:tmdb_id"`
	DismissedAt time.Time `gorm:"column:dismissed_at"`
	Title       *string   `gorm:"column:title"`
	Year        *int      `gorm:"column:year"`
	PosterPath  *string   `gorm:"column:poster_path"`
}

// A title spans several rows (one `tvshows` row per episode, several `movies`
// rows are possible for one TMDB id), so each dismissal joins the newest row of
// its title: one entry per dismissal whatever the number of rows behind it. The
// poster comes from the newest row that has one.
const listDismissalsSQL = `
SELECT d.media_type AS media_type, d.tmdb_id AS tmdb_id, d.dismissed_at AS dismissed_at,
       COALESCE(m.tmdb_title, t.tmdb_title) AS title, COALESCE(m.tmdb_year, t.tmdb_year) AS year,
       CASE d.media_type
         WHEN 'movie' THEN (SELECT m3.poster_path FROM movies m3 WHERE m3.tmdb_id = d.tmdb_id AND m3.poster_path IS NOT NULL ORDER BY m3.id DESC LIMIT 1)
         ELSE (SELECT t3.poster_path FROM tvshows t3 WHERE t3.tmdb_id = d.tmdb_id AND t3.poster_path IS NOT NULL ORDER BY t3.id DESC LIMIT 1)
       END AS poster_path
FROM suggestion_dismissals d
LEFT JOIN movies m ON d.media_type = 'movie' AND m.id = (SELECT MAX(m2.id) FROM movies m2 WHERE m2.tmdb_id = d.tmdb_id)
LEFT JOIN tvshows t ON d.media_type = 'tv' AND t.id = (SELECT MAX(t2.id) FROM tvshows t2 WHERE t2.tmdb_id = d.tmdb_id)
ORDER BY d.dismissed_at DESC, d.id DESC
LIMIT ? OFFSET ?`

// listDismissedSuggestions serves GET /api/v1/suggestions/dismissals: the
// dismissed titles, most recently dismissed first. A title that is no longer
// stored is still listed, without a title, so it can be restored.
func (s *Server) listDismissedSuggestions(c *gin.Context) {
	limit, offset := parsePagination(c)
	db := database.Get()

	var total int64
	if err := db.Model(&models.SuggestionDismissal{}).Count(&total).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to count dismissed titles")
		return
	}

	var rows []dismissedRow
	if err := db.Raw(listDismissalsSQL, limit, offset).Scan(&rows).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to list dismissed titles")
		return
	}

	entries := make([]DismissedSuggestion, 0, len(rows))
	for _, r := range rows {
		e := DismissedSuggestion{MediaType: r.MediaType, TMDBID: r.TMDBID, DismissedAt: r.DismissedAt.UTC()}
		if r.Title != nil {
			e.Title = *r.Title
		}
		if r.Year != nil {
			e.Year = *r.Year
		}
		e.PosterPath = r.PosterPath
		entries = append(entries, e)
	}

	c.JSON(http.StatusOK, PaginatedResponse{
		Data:       entries,
		Total:      total,
		Limit:      limit,
		Offset:     offset,
		TotalPages: int(math.Ceil(float64(total) / float64(limit))),
	})
}

// restoreSuggestion serves DELETE /api/v1/suggestions/dismissals/:media_type/:tmdb_id.
// It is idempotent: restoring a title that is not dismissed answers 204 too.
func (s *Server) restoreSuggestion(c *gin.Context) {
	mediaType := c.Param("media_type")
	if !validDismissalType(mediaType) {
		respondError(c, http.StatusBadRequest, "invalid_media_type", "invalid media_type: "+mediaType+" (expected movie or tv)")
		return
	}
	tmdbID, err := strconv.Atoi(c.Param("tmdb_id"))
	if err != nil || tmdbID <= 0 {
		respondError(c, http.StatusBadRequest, "invalid_tmdb_id", "invalid tmdb_id: expected a positive integer")
		return
	}

	if err := database.Get().Where("media_type = ? AND tmdb_id = ?", mediaType, tmdbID).
		Delete(&models.SuggestionDismissal{}).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to restore the title")
		return
	}
	c.Status(http.StatusNoContent)
}

// titleKey identifies a title the way a dismissal does.
type titleKey struct {
	mediaType string
	tmdbID    int
}

// loadDismissedSet reads every dismissal once, for the exclusion step of a
// suggestions request.
func loadDismissedSet(db *gorm.DB) (map[titleKey]struct{}, error) {
	var rows []models.SuggestionDismissal
	if err := db.Select("media_type", "tmdb_id").Find(&rows).Error; err != nil {
		return nil, err
	}
	set := make(map[titleKey]struct{}, len(rows))
	for _, r := range rows {
		set[titleKey{r.MediaType, r.TMDBID}] = struct{}{}
	}
	return set, nil
}

// excludeDismissed drops the dismissed titles, keeping the ranking order. It is
// applied after ranking, like the library exclusion, so no weighted rating or
// coverage figure depends on a dismissal.
func excludeDismissed(ranked []rankedTitle, dismissed map[titleKey]struct{}) []rankedTitle {
	if len(dismissed) == 0 {
		return ranked
	}
	kept := make([]rankedTitle, 0, len(ranked))
	for _, r := range ranked {
		if _, gone := dismissed[titleKey{r.cand.MediaType, r.cand.TMDBID}]; !gone {
			kept = append(kept, r)
		}
	}
	return kept
}
