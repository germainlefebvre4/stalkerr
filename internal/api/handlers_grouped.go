package api

import (
	"database/sql/driver"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/models"
	"gorm.io/gorm"
)

// flexTime scans a timestamp column regardless of whether the underlying driver
// returns a native time.Time (e.g. postgres) or a formatted string (sqlite,
// notably for values produced by an aggregate expression like MAX(created_at),
// which loses the column's declared type information).
type flexTime struct {
	time.Time
}

var flexTimeLayouts = []string{
	time.RFC3339Nano,
	time.RFC3339,
	"2006-01-02 15:04:05.999999999-07:00",
	"2006-01-02T15:04:05.999999999-07:00",
	"2006-01-02 15:04:05.999999999",
	"2006-01-02T15:04:05.999999999",
	"2006-01-02 15:04:05",
}

func (ft *flexTime) Scan(value interface{}) error {
	if value == nil {
		return nil
	}
	switch v := value.(type) {
	case time.Time:
		ft.Time = v
		return nil
	case string:
		for _, layout := range flexTimeLayouts {
			if t, err := time.Parse(layout, v); err == nil {
				ft.Time = t
				return nil
			}
		}
		return fmt.Errorf("flexTime: cannot parse time value %q", v)
	case []byte:
		return ft.Scan(string(v))
	default:
		return fmt.Errorf("flexTime: unsupported source type %T", value)
	}
}

func (ft flexTime) Value() (driver.Value, error) {
	return ft.Time, nil
}

// itemGroupRow mirrors the column shape produced by the UNION ALL of the four
// grouped-listing aggregates (movies, tvshows, unmatched movies, unmatched tvshows).
type itemGroupRow struct {
	Type                  string   `gorm:"column:type"`
	MovieID               *uint    `gorm:"column:movie_id"`
	TMDBID                *int     `gorm:"column:tmdb_id"`
	Title                 *string  `gorm:"column:title"`
	Year                  *int     `gorm:"column:year"`
	SeasonStart           *int     `gorm:"column:season_start"`
	SeasonEnd             *int     `gorm:"column:season_end"`
	LatestActivity        flexTime `gorm:"column:latest_activity"`
	LatestProcessingLogID *uint    `gorm:"column:latest_processing_log_id"`
	PosterPath            *string  `gorm:"column:poster_path"`
	ItemCount             int      `gorm:"column:item_count"`

	// One column per models.ProcessingState (see groupedCountColumns).
	CountProcessed   int `gorm:"column:count_processed"`
	CountPending     int `gorm:"column:count_pending"`
	CountDownloading int `gorm:"column:count_downloading"`
	CountOrganizing  int `gorm:"column:count_organizing"`
	CountDownloaded  int `gorm:"column:count_downloaded"`
	CountFailed      int `gorm:"column:count_failed"`
	CountCancelled   int `gorm:"column:count_cancelled"`
}

// itemGroupKey identifies one group of the requested page: ID is the movie id
// for a movie, the TMDB id for a TV show and nil for the two unmatched
// pseudo-groups. Total is the number of groups over all pages.
type itemGroupKey struct {
	Type  string `gorm:"column:type"`
	ID    *int64 `gorm:"column:group_id"`
	Total int64  `gorm:"column:total"`
}

// name is the comparable identity of the group.
func (k itemGroupKey) name() string {
	if k.ID == nil {
		return k.Type
	}
	return fmt.Sprintf("%s:%d", k.Type, *k.ID)
}

// key is the identity of an aggregated row, matching itemGroupKey.name.
func (r itemGroupRow) key() string {
	k := itemGroupKey{Type: r.Type}
	switch {
	case r.MovieID != nil:
		id := int64(*r.MovieID)
		k.ID = &id
	case r.TMDBID != nil:
		id := int64(*r.TMDBID)
		k.ID = &id
	}
	return k.name()
}

// stateCounts assembles the per-state columns into the response map, omitting
// zero entries.
func (r itemGroupRow) stateCounts() map[string]int {
	byState := map[models.ProcessingState]int{
		models.StateProcessed:   r.CountProcessed,
		models.StatePending:     r.CountPending,
		models.StateDownloading: r.CountDownloading,
		models.StateOrganizing:  r.CountOrganizing,
		models.StateDownloaded:  r.CountDownloaded,
		models.StateFailed:      r.CountFailed,
		models.StateCancelled:   r.CountCancelled,
	}
	counts := make(map[string]int, len(byState))
	for state, n := range byState {
		if n > 0 {
			counts[string(state)] = n
		}
	}
	return counts
}

// groupedStateColumn is the SQL alias holding the number of scoped items in a
// given pipeline state for a group (one column per models.ProcessingState).
func groupedStateColumn(state models.ProcessingState) string {
	return "count_" + string(state)
}

// groupedCountColumns renders the item_count and per-state count select-list
// shared by the four UNION arms. scope is a SQL boolean expression selecting
// the rows that belong to the group's counted set (latest run, or all rows
// when no run is attributed).
func groupedCountColumns(scope string) string {
	cols := fmt.Sprintf("SUM(CASE WHEN %s THEN 1 ELSE 0 END) AS item_count", scope)
	for _, st := range models.AllProcessingStates {
		cols += fmt.Sprintf(",\n\t\t\tSUM(CASE WHEN %s AND state = '%s' THEN 1 ELSE 0 END) AS %s",
			scope, st, groupedStateColumn(st))
	}
	return cols
}

const groupedLatestRunScope = "(group_latest_log_id IS NULL OR processing_log_id = group_latest_log_id)"

func (r itemGroupRow) toResponse() ItemGroupResponse {
	return ItemGroupResponse{
		Type:                  r.Type,
		MovieID:               r.MovieID,
		TMDBID:                r.TMDBID,
		Title:                 r.Title,
		Year:                  r.Year,
		SeasonStart:           r.SeasonStart,
		SeasonEnd:             r.SeasonEnd,
		LatestActivity:        r.LatestActivity.Format("2006-01-02T15:04:05Z07:00"),
		LatestProcessingLogID: r.LatestProcessingLogID,
		ItemCount:             r.ItemCount,
		StateCounts:           r.stateCounts(),
		PosterPath:            r.PosterPath,
	}
}

// listItemGroups returns a paginated, server-side aggregation of processed_lines
// collapsed to one row per distinct movie or TV show (plus two fixed pseudo-groups
// for unmatched items), ordered by each group's most recent underlying item
// activity descending. See openspec/changes/playlist-grouped-media-view/design.md.
//
// It runs in two passes: pageItemGroupKeys picks the groups of the page from
// their latest activity alone, then loadItemGroupRows computes the detailed
// aggregates for those groups only. Aggregating the whole catalogue in detail
// to keep a few rows of it is too slow on large playlists.
func (s *Server) listItemGroups(c *gin.Context) {
	db := database.Get()
	limit, offset := parsePagination(c)

	filterSQL, filterArgs := buildItemFilterConditions(c, db)
	filterClause := ""
	if filterSQL != "" {
		filterClause = "AND " + filterSQL
	}

	keys, total, err := pageItemGroupKeys(db, filterClause, filterArgs, limit, offset)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to fetch grouped items")
		return
	}

	rows, err := loadItemGroupRows(db, filterClause, filterArgs, keys)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to fetch grouped items")
		return
	}

	responses := make([]ItemGroupResponse, len(rows))
	for i, row := range rows {
		responses[i] = row.toResponse()
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))

	c.JSON(http.StatusOK, PaginatedResponse{
		Data:       responses,
		Total:      total,
		Limit:      limit,
		Offset:     offset,
		TotalPages: totalPages,
	})
}

// pageItemGroupKeys returns the groups of one page, latest activity first, and
// the total number of groups. Ties are broken by type then id, so pages are
// stable.
func pageItemGroupKeys(db *gorm.DB, filterClause string, filterArgs []interface{}, limit, offset int) ([]itemGroupKey, int64, error) {
	// SQLite's compound-select grammar rejects parenthesized arms (each arm
	// must be a bare SELECT), unlike postgres which allows either form, so the
	// arms are joined without wrapping parens to stay portable across both.
	unionSQL := fmt.Sprintf(`
		SELECT 'movie' AS type, pl.movie_id AS group_id, MAX(pl.created_at) AS latest_activity
		FROM processed_lines pl
		JOIN movies m ON m.id = pl.movie_id
		WHERE pl.content_type = 'movies' AND pl.movie_id IS NOT NULL %[1]s
		GROUP BY pl.movie_id
		UNION ALL
		SELECT 'tvshow' AS type, t.tmdb_id AS group_id, MAX(pl.created_at) AS latest_activity
		FROM processed_lines pl
		JOIN tvshows t ON t.id = pl.tv_show_id
		WHERE pl.content_type = 'tvshows' AND pl.tv_show_id IS NOT NULL %[1]s
		GROUP BY t.tmdb_id
		UNION ALL
		SELECT 'unmatched_movies' AS type, CAST(NULL AS INTEGER) AS group_id, MAX(created_at) AS latest_activity
		FROM processed_lines
		WHERE content_type = 'movies' AND movie_id IS NULL %[1]s
		HAVING COUNT(*) > 0
		UNION ALL
		SELECT 'unmatched_tvshows' AS type, CAST(NULL AS INTEGER) AS group_id, MAX(created_at) AS latest_activity
		FROM processed_lines
		WHERE content_type = 'tvshows' AND tv_show_id IS NULL %[1]s
		HAVING COUNT(*) > 0
	`, filterClause)

	// Each arm references the same filter placeholders, in the same order, so
	// the shared filter args are repeated once per arm.
	var unionArgs []interface{}
	for i := 0; i < 4; i++ {
		unionArgs = append(unionArgs, filterArgs...)
	}

	var keys []itemGroupKey
	pageSQL := fmt.Sprintf("SELECT type, group_id, COUNT(*) OVER () AS total FROM (%s) AS grouped ORDER BY latest_activity DESC, type, group_id LIMIT ? OFFSET ?", unionSQL)
	pageArgs := append(append([]interface{}{}, unionArgs...), limit, offset)
	if err := db.Raw(pageSQL, pageArgs...).Scan(&keys).Error; err != nil {
		return nil, 0, err
	}
	if len(keys) > 0 {
		return keys, keys[0].Total, nil
	}

	// A page past the end carries no row to read the total from.
	var total int64
	countSQL := fmt.Sprintf("SELECT COUNT(*) FROM (%s) AS grouped", unionSQL)
	if err := db.Raw(countSQL, unionArgs...).Scan(&total).Error; err != nil {
		return nil, 0, err
	}
	return nil, total, nil
}

// loadItemGroupRows computes the detailed aggregates of the given groups and
// returns them in the order of keys.
func loadItemGroupRows(db *gorm.DB, filterClause string, filterArgs []interface{}, keys []itemGroupKey) ([]itemGroupRow, error) {
	if len(keys) == 0 {
		return nil, nil
	}

	ids := map[string][]int64{}
	present := map[string]bool{}
	for _, k := range keys {
		present[k.Type] = true
		if k.ID != nil {
			ids[k.Type] = append(ids[k.Type], *k.ID)
		}
	}

	// item_count and the per-state counts are scoped like the season range
	// below: the group's latest processing run, or its whole history when no
	// run is attributed. See groupedCountColumns.
	moviesArm := fmt.Sprintf(`
		SELECT
			'movie' AS type,
			movie_id AS movie_id,
			CAST(NULL AS INTEGER) AS tmdb_id,
			MAX(tmdb_title) AS title,
			MAX(tmdb_year) AS year,
			CAST(NULL AS INTEGER) AS season_start,
			CAST(NULL AS INTEGER) AS season_end,
			MAX(created_at) AS latest_activity,
			MAX(processing_log_id) AS latest_processing_log_id,
			MAX(poster_path) AS poster_path,
			%s
		FROM (
			SELECT
				m.id AS movie_id,
				m.tmdb_title AS tmdb_title,
				m.tmdb_year AS tmdb_year,
				m.poster_path AS poster_path,
				pl.created_at AS created_at,
				pl.processing_log_id AS processing_log_id,
				pl.state AS state,
				MAX(pl.processing_log_id) OVER (PARTITION BY m.id) AS group_latest_log_id
			FROM processed_lines pl
			JOIN movies m ON m.id = pl.movie_id
			WHERE pl.content_type = 'movies' AND pl.movie_id IN ? %s
		) movie_rows
		GROUP BY movie_id
	`, groupedCountColumns(groupedLatestRunScope), filterClause)

	// season_start/season_end are scoped to the group's most-recent processing
	// run (group_latest_log_id), falling back to the full history when no run
	// is attributed (group_latest_log_id IS NULL, which happens when every row
	// in the group predates run attribution). See design.md - Decisions.
	tvshowsArm := fmt.Sprintf(`
		SELECT
			'tvshow' AS type,
			CAST(NULL AS INTEGER) AS movie_id,
			tmdb_id AS tmdb_id,
			MAX(tmdb_title) AS title,
			MAX(tmdb_year) AS year,
			MIN(CASE WHEN group_latest_log_id IS NULL OR processing_log_id = group_latest_log_id THEN season END) AS season_start,
			MAX(CASE WHEN group_latest_log_id IS NULL OR processing_log_id = group_latest_log_id THEN season END) AS season_end,
			MAX(created_at) AS latest_activity,
			MAX(processing_log_id) AS latest_processing_log_id,
			MAX(poster_path) AS poster_path,
			%s
		FROM (
			SELECT
				t.tmdb_id AS tmdb_id,
				t.tmdb_title AS tmdb_title,
				t.tmdb_year AS tmdb_year,
				t.poster_path AS poster_path,
				t.season AS season,
				pl.created_at AS created_at,
				pl.processing_log_id AS processing_log_id,
				pl.state AS state,
				MAX(pl.processing_log_id) OVER (PARTITION BY t.tmdb_id) AS group_latest_log_id
			FROM processed_lines pl
			JOIN tvshows t ON t.id = pl.tv_show_id
			WHERE pl.content_type = 'tvshows' AND t.tmdb_id IN ? %s
		) tvshow_rows
		GROUP BY tmdb_id
	`, groupedCountColumns(groupedLatestRunScope), filterClause)

	unmatchedMoviesArm := fmt.Sprintf(`
		SELECT
			'unmatched_movies' AS type,
			CAST(NULL AS INTEGER) AS movie_id,
			CAST(NULL AS INTEGER) AS tmdb_id,
			CAST(NULL AS TEXT) AS title,
			CAST(NULL AS INTEGER) AS year,
			CAST(NULL AS INTEGER) AS season_start,
			CAST(NULL AS INTEGER) AS season_end,
			MAX(created_at) AS latest_activity,
			MAX(processing_log_id) AS latest_processing_log_id,
			CAST(NULL AS TEXT) AS poster_path,
			%s
		FROM (
			SELECT
				pl.created_at AS created_at,
				pl.processing_log_id AS processing_log_id,
				pl.state AS state,
				MAX(pl.processing_log_id) OVER () AS group_latest_log_id
			FROM processed_lines pl
			WHERE pl.content_type = 'movies' AND pl.movie_id IS NULL %s
		) unmatched_rows
		HAVING COUNT(*) > 0
	`, groupedCountColumns(groupedLatestRunScope), filterClause)

	unmatchedTVShowsArm := fmt.Sprintf(`
		SELECT
			'unmatched_tvshows' AS type,
			CAST(NULL AS INTEGER) AS movie_id,
			CAST(NULL AS INTEGER) AS tmdb_id,
			CAST(NULL AS TEXT) AS title,
			CAST(NULL AS INTEGER) AS year,
			CAST(NULL AS INTEGER) AS season_start,
			CAST(NULL AS INTEGER) AS season_end,
			MAX(created_at) AS latest_activity,
			MAX(processing_log_id) AS latest_processing_log_id,
			CAST(NULL AS TEXT) AS poster_path,
			%s
		FROM (
			SELECT
				pl.created_at AS created_at,
				pl.processing_log_id AS processing_log_id,
				pl.state AS state,
				MAX(pl.processing_log_id) OVER () AS group_latest_log_id
			FROM processed_lines pl
			WHERE pl.content_type = 'tvshows' AND pl.tv_show_id IS NULL %s
		) unmatched_rows
		HAVING COUNT(*) > 0
	`, groupedCountColumns(groupedLatestRunScope), filterClause)

	var armsSQL []string
	var args []interface{}
	if present["movie"] {
		armsSQL = append(armsSQL, moviesArm)
		args = append(append(args, ids["movie"]), filterArgs...)
	}
	if present["tvshow"] {
		armsSQL = append(armsSQL, tvshowsArm)
		args = append(append(args, ids["tvshow"]), filterArgs...)
	}
	if present["unmatched_movies"] {
		armsSQL = append(armsSQL, unmatchedMoviesArm)
		args = append(args, filterArgs...)
	}
	if present["unmatched_tvshows"] {
		armsSQL = append(armsSQL, unmatchedTVShowsArm)
		args = append(args, filterArgs...)
	}

	var found []itemGroupRow
	if err := db.Raw(strings.Join(armsSQL, " UNION ALL "), args...).Scan(&found).Error; err != nil {
		return nil, err
	}
	byKey := make(map[string]itemGroupRow, len(found))
	for _, row := range found {
		byKey[row.key()] = row
	}

	rows := make([]itemGroupRow, 0, len(keys))
	for _, k := range keys {
		if row, ok := byKey[k.name()]; ok {
			rows = append(rows, row) // absent if removed since the first pass
		}
	}
	return rows, nil
}
