package models

import "time"

// SuggestionDismissal records that the user is not interested in a suggested
// title. It identifies a title (a movie, or a whole TV show), never a playlist
// line, with the same (media_type, tmdb_id) identity as MediaRating. The
// application has a single user, so a dismissal is global and carries no user
// id. It has no expiry: only a restoration deletes the row.
//
// There is deliberately no foreign key to movies or tvshows: those rows are
// rewritten by processing and may disappear, and the dismissal must survive.
type SuggestionDismissal struct {
	ID          uint      `gorm:"primaryKey"`
	MediaType   string    `gorm:"type:varchar(10);not null;uniqueIndex:idx_suggestion_dismissals_unique,priority:1"`
	TMDBID      int       `gorm:"column:tmdb_id;not null;uniqueIndex:idx_suggestion_dismissals_unique,priority:2"`
	DismissedAt time.Time `gorm:"not null;index:idx_suggestion_dismissals_dismissed_at"`
}

// TableName specifies the table name for SuggestionDismissal
func (SuggestionDismissal) TableName() string {
	return "suggestion_dismissals"
}
