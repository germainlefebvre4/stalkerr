package models_test

import (
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

// AutoMigrate creates media_ratings next to existing tables without touching
// their rows, and enforces one cache row per (media_type, tmdb_id).
func TestMediaRating_AutoMigrate_CreatesTableWithoutTouchingExistingTables(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)

	require.NoError(t, db.AutoMigrate(&models.Movie{}))
	movie := models.Movie{TMDBID: 603, TMDBTitle: "The Matrix", TMDBYear: 1999}
	require.NoError(t, db.Create(&movie).Error)
	require.False(t, db.Migrator().HasTable(&models.MediaRating{}))

	require.NoError(t, db.AutoMigrate(&models.MediaRating{}))

	require.True(t, db.Migrator().HasTable("media_ratings"))
	var reloaded models.Movie
	require.NoError(t, db.First(&reloaded, movie.ID).Error)
	require.Equal(t, "The Matrix", reloaded.TMDBTitle)

	for _, col := range []string{
		"media_type", "tmdb_id", "tmdb_score", "tmdb_votes",
		"rt_critics_score", "rt_critics_votes", "rt_critics_fresh",
		"rt_audience_score", "rt_audience_votes", "rt_path",
		"tmdb_fetched_at", "mdblist_fetched_at",
	} {
		require.Truef(t, db.Migrator().HasColumn(&models.MediaRating{}, col), "missing column %s", col)
	}
}

func TestMediaRating_UniquePerTypeAndTMDBID(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&models.MediaRating{}))

	now := time.Now()
	require.NoError(t, db.Create(&models.MediaRating{MediaType: models.MediaTypeTV, TMDBID: 1, TMDBFetchedAt: &now}).Error)

	// Same id, other media type: allowed (TMDB ids are only unique per type).
	require.NoError(t, db.Create(&models.MediaRating{MediaType: models.MediaTypeMovie, TMDBID: 1}).Error)

	// Same type and id: rejected.
	require.Error(t, db.Create(&models.MediaRating{MediaType: models.MediaTypeTV, TMDBID: 1}).Error)

	// Scores are nullable: a fresh row reads them back as nil, not 0.
	var row models.MediaRating
	require.NoError(t, db.First(&row, "media_type = ? AND tmdb_id = ?", models.MediaTypeMovie, 1).Error)
	require.Nil(t, row.TMDBScore)
	require.Nil(t, row.RTCriticsScore)
	require.Nil(t, row.MDBListFetchedAt)
}
