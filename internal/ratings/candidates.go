package ratings

import (
	"fmt"
	"time"

	"github.com/glefebvre/stalkeer/internal/models"
	"gorm.io/gorm"
)

const (
	// RecentWindow is how far back a title's newest processed line may be for
	// the title to count as "recently processed".
	RecentWindow = 7 * 24 * time.Hour
	// RefreshAfter is the age from which a stored TMDB result is refreshed by
	// the batch backfill (the lazy per-item path refreshes after FreshFor).
	RefreshAfter = 30 * 24 * time.Hour
)

// Candidate is one title (a movie, or a whole TV show) eligible to be
// suggested: matched to TMDB, with at least one `processed` line and none in a
// possessed state. Its score columns come from the ratings cache and are nil
// while the title has not been scored.
type Candidate struct {
	MediaType string `gorm:"column:media_type"`
	TMDBID    int    `gorm:"column:tmdb_id"`
	// LineID is the representative line: the title's most recently created
	// `processed` line (ids grow with insertion and created_at is preserved on
	// update, so the highest id is the newest line).
	LineID uint `gorm:"column:line_id"`
	// RecentFlag is 1 when a `processed` line was created inside the recent
	// window. It is measured on created_at, never on processed_at, so
	// re-processing an old line does not make its title recent.
	RecentFlag int `gorm:"column:recent"`

	TMDBScore     *int       `gorm:"column:tmdb_score"`
	TMDBVotes     *int       `gorm:"column:tmdb_votes"`
	TMDBFetchedAt *time.Time `gorm:"column:tmdb_fetched_at"`

	// Genres and Year are those of the representative line's movie or TV show
	// row, the values a card shows. Genres is the stored text (names joined
	// with ", "), nil when the title has none; Year is 0 when unknown. They are
	// filled by EligibleTitles only, not by BackfillSelection.
	Genres *string `gorm:"column:tmdb_genres"`
	Year   int     `gorm:"column:tmdb_year"`
}

// Recent reports whether the title was processed inside the recent window.
func (c Candidate) Recent() bool { return c.RecentFlag == 1 }

// possessedStates are the line states that mean the title is owned (or being
// obtained). Failed and cancelled lines deliberately do not count.
var possessedStates = []models.ProcessingState{
	models.StatePending, models.StateDownloading, models.StateOrganizing, models.StateDownloaded,
}

// eligibleSQL derives the eligible titles from processed_lines in one
// aggregate, using only constructs that run unchanged on SQLite (tests) and
// PostgreSQL (production). It takes one argument: the "recent" cutoff.
func eligibleSQL() string {
	return fmt.Sprintf(`
SELECT l.media_type AS media_type, l.tmdb_id AS tmdb_id,
       MAX(CASE WHEN l.state = '%[1]s' THEN l.id END) AS line_id,
       MAX(CASE WHEN l.state = '%[1]s' AND l.created_at >= ? THEN 1 ELSE 0 END) AS recent
FROM (
    SELECT '%[2]s' AS media_type, m.tmdb_id AS tmdb_id, pl.id AS id, pl.state AS state, pl.created_at AS created_at
    FROM processed_lines pl JOIN movies m ON m.id = pl.movie_id
    WHERE m.tmdb_id > 0
    UNION ALL
    SELECT '%[3]s' AS media_type, t.tmdb_id AS tmdb_id, pl.id AS id, pl.state AS state, pl.created_at AS created_at
    FROM processed_lines pl JOIN tvshows t ON t.id = pl.tv_show_id
    WHERE t.tmdb_id > 0
) l
GROUP BY l.media_type, l.tmdb_id
HAVING MAX(CASE WHEN l.state = '%[1]s' THEN 1 ELSE 0 END) = 1
   AND MAX(CASE WHEN l.state IN ('%[4]s','%[5]s','%[6]s','%[7]s') THEN 1 ELSE 0 END) = 0`,
		models.StateProcessed, models.MediaTypeMovie, models.MediaTypeTV,
		possessedStates[0], possessedStates[1], possessedStates[2], possessedStates[3])
}

// withRatingsSQL joins the eligible titles to the ratings cache.
func withRatingsSQL() string {
	return `
SELECT c.media_type AS media_type, c.tmdb_id AS tmdb_id, c.line_id AS line_id, c.recent AS recent,
       mr.tmdb_score AS tmdb_score, mr.tmdb_votes AS tmdb_votes, mr.tmdb_fetched_at AS tmdb_fetched_at
FROM (` + eligibleSQL() + `) c
LEFT JOIN media_ratings mr ON mr.media_type = c.media_type AND mr.tmdb_id = c.tmdb_id`
}

// withFacetsSQL adds the genres and the year of the representative line to the
// eligible titles. It wraps withRatingsSQL instead of changing it, so the
// backfill query keeps its shape. The representative line is the one the card
// shows, so a facet never matches a title for a value the user cannot see. A
// line points to one movie or one TV show row, so the joins add no row.
func withFacetsSQL() string {
	return `
SELECT w.*, COALESCE(m.tmdb_genres, t.tmdb_genres) AS tmdb_genres,
       COALESCE(m.tmdb_year, t.tmdb_year, 0) AS tmdb_year
FROM (` + withRatingsSQL() + `) w
LEFT JOIN processed_lines pl ON pl.id = w.line_id
LEFT JOIN movies m ON w.media_type = '` + models.MediaTypeMovie + `' AND m.id = pl.movie_id
LEFT JOIN tvshows t ON w.media_type = '` + models.MediaTypeTV + `' AND t.id = pl.tv_show_id`
}

// EligibleTitles returns every eligible title (one row per media type and
// TMDB id) with its stored TMDB score, genres and year, in no particular
// order. now fixes the "recent" window so callers and tests agree on it.
func EligibleTitles(db *gorm.DB, now time.Time) ([]Candidate, error) {
	var out []Candidate
	if err := db.Raw(withFacetsSQL(), now.Add(-RecentWindow)).Scan(&out).Error; err != nil {
		return nil, fmt.Errorf("ratings: eligible titles: %w", err)
	}
	return out, nil
}

// backfillWhere keeps titles with no stored TMDB result, or one older than the
// refresh age. Both timestamps are bound parameters, in this order.
const backfillWhere = ` WHERE tmdb_fetched_at IS NULL OR tmdb_fetched_at < ?`

// BackfillSelection returns up to limit titles to score, in priority order:
//
//  0. never fetched, with a `processed` line created in the last 7 days;
//  1. other never-fetched titles, most recently created line first;
//  2. titles whose stored result is older than 30 days, oldest result first.
//
// total is the number of titles that qualify, before the limit.
func BackfillSelection(db *gorm.DB, now time.Time, limit int) (titles []Candidate, total int64, err error) {
	recentCutoff := now.Add(-RecentWindow)
	staleCutoff := now.Add(-RefreshAfter)

	err = db.Raw(`SELECT COUNT(*) FROM (`+withRatingsSQL()+`) w`+backfillWhere, recentCutoff, staleCutoff).
		Scan(&total).Error
	if err != nil {
		return nil, 0, fmt.Errorf("ratings: count backfill candidates: %w", err)
	}
	if limit <= 0 || total == 0 {
		return nil, total, nil
	}

	query := `SELECT * FROM (` + withRatingsSQL() + `) w` + backfillWhere + `
ORDER BY CASE WHEN tmdb_fetched_at IS NOT NULL THEN 2 WHEN recent = 1 THEN 0 ELSE 1 END ASC,
         CASE WHEN tmdb_fetched_at IS NULL THEN -line_id ELSE 0 END ASC,
         tmdb_fetched_at ASC,
         media_type ASC, tmdb_id ASC
LIMIT ?`
	if err := db.Raw(query, recentCutoff, staleCutoff, limit).Scan(&titles).Error; err != nil {
		return nil, 0, fmt.Errorf("ratings: select backfill candidates: %w", err)
	}
	return titles, total, nil
}
