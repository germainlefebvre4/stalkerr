package processor

import (
	"net/http"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/classifier"
	"github.com/glefebvre/stalkeer/internal/config"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/filter"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/parser"
)

// seedEligibleMovie stores a matched movie with one `processed` line and a
// poster (so the rich-metadata backfill leaves it alone).
func seedEligibleMovie(t *testing.T) {
	t.Helper()
	const tmdbID = 777
	db := database.Get()
	poster := "/p.jpg"
	movie := models.Movie{TMDBID: tmdbID, TMDBTitle: "Candidate", TMDBYear: 2020, PosterPath: &poster}
	if err := db.Create(&movie).Error; err != nil {
		t.Fatalf("create movie: %v", err)
	}
	now := time.Now().UTC()
	line := models.ProcessedLine{
		LineContent: "seed", SourceName: "seed", LineHash: "seed-hash", TvgName: "Candidate", GroupTitle: "Movies",
		ProcessedAt: now, ContentType: models.ContentTypeMovies, MovieID: &movie.ID,
		State: models.StateProcessed, CreatedAt: now, UpdatedAt: now,
	}
	if err := db.Create(&line).Error; err != nil {
		t.Fatalf("create line: %v", err)
	}
}

// ratingsRunProcessor builds a Processor over a playlist that adds nothing
// scoreable by itself, so the only TMDB traffic is the backfill's.
func ratingsRunProcessor(t *testing.T, client *tmdb.Client) *Processor {
	t.Helper()
	config.SetConfig(&config.Config{TMDB: config.TMDBConfig{
		RatingsBackfillMaxTitles: 50,
		RatingsBackfillBudget:    time.Minute,
	}})
	tmpFile := createTestM3U(t, "#EXTM3U\n#EXTINF:-1,Some Channel\nhttp://example.com/stream.ts")
	f := filter.NewManager()
	if err := f.LoadAll(); err != nil {
		t.Fatalf("load filters: %v", err)
	}
	return &Processor{
		filePath:   tmpFile,
		sourceName: "default",
		parser:     parser.NewParserWithLogger(tmpFile, "default", logger.AppLogger()),
		classifier: classifier.New(),
		filter:     f,
		tmdbClient: client,
		logger:     logger.AppLogger(),
		db:         database.Get(),
	}
}

func ratingsTMDBServer(t *testing.T, calls *int32) string {
	t.Helper()
	srv := newTMDBTestServer(t, func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(calls, 1)
		w.Header().Set("Content-Type", "application/json")
		if _, err := w.Write([]byte(`{"id": 777, "title": "Candidate", "release_date": "2020-01-01", "vote_average": 7.8, "vote_count": 640, "genres": []}`)); err != nil {
			t.Error(err)
		}
	})
	return srv.URL
}

func TestProcess_RatingsBackfillRunsAfterMetadataBackfill(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping integration test in short mode")
	}
	setupTestDB(t)
	seedEligibleMovie(t)

	var calls int32
	p := ratingsRunProcessor(t, newTMDBClientForTest(t, ratingsTMDBServer(t, &calls)))

	if _, err := p.Process(ProcessOptions{}); err != nil {
		t.Fatalf("Process error: %v", err)
	}

	var row models.MediaRating
	if err := database.Get().Where("media_type = ? AND tmdb_id = ?", models.MediaTypeMovie, 777).First(&row).Error; err != nil {
		t.Fatalf("expected a stored rating: %v", err)
	}
	if row.TMDBScore == nil || *row.TMDBScore != 78 || row.TMDBVotes == nil || *row.TMDBVotes != 640 {
		t.Errorf("stored rating = %+v, want 78%% on 640 votes", row)
	}
	if row.MDBListFetchedAt != nil {
		t.Error("the backfill must not touch the MDBList part")
	}
}

func TestProcess_RatingsBackfillSkippedWithSkipTMDB(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping integration test in short mode")
	}
	setupTestDB(t)
	seedEligibleMovie(t)

	var calls int32
	p := ratingsRunProcessor(t, newTMDBClientForTest(t, ratingsTMDBServer(t, &calls)))

	if _, err := p.Process(ProcessOptions{SkipTMDB: true}); err != nil {
		t.Fatalf("Process error: %v", err)
	}
	if n := atomic.LoadInt32(&calls); n != 0 {
		t.Errorf("TMDB calls with SkipTMDB = %d, want 0", n)
	}
	var count int64
	database.Get().Model(&models.MediaRating{}).Count(&count)
	if count != 0 {
		t.Errorf("ratings stored with SkipTMDB = %d, want 0", count)
	}
}

func TestProcess_RatingsBackfillSkippedWhenTMDBDisabled(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping integration test in short mode")
	}
	setupTestDB(t)
	seedEligibleMovie(t)

	p := ratingsRunProcessor(t, nil) // no TMDB client: disabled or no key

	stats, err := p.Process(ProcessOptions{})
	if err != nil {
		t.Fatalf("Process error: %v", err)
	}
	if stats.Errors != 0 {
		t.Errorf("a disabled TMDB must not report errors, got %d", stats.Errors)
	}
	var count int64
	database.Get().Model(&models.MediaRating{}).Count(&count)
	if count != 0 {
		t.Errorf("ratings stored without a TMDB client = %d, want 0", count)
	}
}

func TestProcess_RatingsBackfillErrorDoesNotChangeRunStatus(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping integration test in short mode")
	}
	setupTestDB(t)
	seedEligibleMovie(t)

	// The step cannot read its selection once the ratings table is gone.
	if err := database.Get().Migrator().DropTable(&models.MediaRating{}); err != nil {
		t.Fatalf("drop table: %v", err)
	}

	var calls int32
	p := ratingsRunProcessor(t, newTMDBClientForTest(t, ratingsTMDBServer(t, &calls)))

	stats, err := p.Process(ProcessOptions{})
	if err != nil {
		t.Fatalf("a failing ratings step must not fail the run: %v", err)
	}
	if stats.Errors != 0 {
		t.Errorf("run errors = %d, want 0", stats.Errors)
	}
	var log models.ProcessingLog
	if err := database.Get().Order("id DESC").First(&log).Error; err != nil {
		t.Fatalf("processing log: %v", err)
	}
	if log.Status != "success" {
		t.Errorf("run status = %q, want success", log.Status)
	}
}
