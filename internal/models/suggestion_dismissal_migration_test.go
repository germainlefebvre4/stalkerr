package models_test

import (
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

// AutoMigrate creates suggestion_dismissals next to existing tables without
// touching their rows, and a second run changes nothing.
func TestSuggestionDismissal_AutoMigrate_CreatesTableAndIsIdempotent(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)

	require.NoError(t, db.AutoMigrate(&models.Movie{}))
	movie := models.Movie{TMDBID: 603, TMDBTitle: "The Matrix", TMDBYear: 1999}
	require.NoError(t, db.Create(&movie).Error)
	require.False(t, db.Migrator().HasTable(&models.SuggestionDismissal{}))

	require.NoError(t, db.AutoMigrate(&models.SuggestionDismissal{}))
	require.True(t, db.Migrator().HasTable("suggestion_dismissals"))
	for _, col := range []string{"media_type", "tmdb_id", "dismissed_at"} {
		require.Truef(t, db.Migrator().HasColumn(&models.SuggestionDismissal{}, col), "missing column %s", col)
	}

	dismissedAt := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	require.NoError(t, db.Create(&models.SuggestionDismissal{
		MediaType: models.MediaTypeMovie, TMDBID: 603, DismissedAt: dismissedAt,
	}).Error)

	// A second migration is a no-op: the table and its row are unchanged.
	require.NoError(t, db.AutoMigrate(&models.SuggestionDismissal{}))
	var rows []models.SuggestionDismissal
	require.NoError(t, db.Find(&rows).Error)
	require.Len(t, rows, 1)
	require.True(t, rows[0].DismissedAt.Equal(dismissedAt))

	var reloaded models.Movie
	require.NoError(t, db.First(&reloaded, movie.ID).Error)
	require.Equal(t, "The Matrix", reloaded.TMDBTitle)
}

func TestSuggestionDismissal_UniquePerTypeAndTMDBID(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&models.SuggestionDismissal{}))

	now := time.Now()
	require.NoError(t, db.Create(&models.SuggestionDismissal{MediaType: models.MediaTypeTV, TMDBID: 1, DismissedAt: now}).Error)

	// Same id, other media type: allowed (TMDB ids are only unique per type).
	require.NoError(t, db.Create(&models.SuggestionDismissal{MediaType: models.MediaTypeMovie, TMDBID: 1, DismissedAt: now}).Error)

	// Same type and id: rejected.
	require.Error(t, db.Create(&models.SuggestionDismissal{MediaType: models.MediaTypeTV, TMDBID: 1, DismissedAt: now}).Error)
}
