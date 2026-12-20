package models

import "time"

// Media types stored in MediaRating.MediaType.
const (
	MediaTypeMovie = "movie"
	MediaTypeTV    = "tv"
)

// MediaRating caches the audience/critic scores of one movie or one TV show
// (not one episode: tvshows rows are per episode, a rating belongs to the
// series). The two upstream sources refresh independently, so each has its own
// fetched-at timestamp: a missing MDBList key must not make the TMDB part look
// stale, and vice versa.
//
// A nil score with a non-nil fetched-at is a cached "no data" answer.
type MediaRating struct {
	ID        uint   `gorm:"primaryKey"`
	MediaType string `gorm:"type:varchar(10);not null;uniqueIndex:idx_media_ratings_unique,priority:1"`
	TMDBID    int    `gorm:"column:tmdb_id;not null;uniqueIndex:idx_media_ratings_unique,priority:2"`

	TMDBScore *int `gorm:"column:tmdb_score"`
	TMDBVotes *int `gorm:"column:tmdb_votes"`

	RTCriticsScore  *int  `gorm:"column:rt_critics_score"`
	RTCriticsVotes  *int  `gorm:"column:rt_critics_votes"`
	RTCriticsFresh  *bool `gorm:"column:rt_critics_fresh"`
	RTAudienceScore *int  `gorm:"column:rt_audience_score"`
	RTAudienceVotes *int  `gorm:"column:rt_audience_votes"`
	// RTPath is the relative Rotten Tomatoes page path ("/tv/mobland"), already
	// validated; empty when unknown.
	RTPath string `gorm:"column:rt_path;type:varchar(255);not null;default:''"`

	TMDBFetchedAt    *time.Time `gorm:"column:tmdb_fetched_at"`
	MDBListFetchedAt *time.Time `gorm:"column:mdblist_fetched_at"`

	CreatedAt time.Time `gorm:"not null"`
	UpdatedAt time.Time `gorm:"not null"`
}

// TableName specifies the table name for MediaRating
func (MediaRating) TableName() string {
	return "media_ratings"
}
