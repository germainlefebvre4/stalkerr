package ratings

import (
	"fmt"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/models"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

var testNow = time.Date(2026, 6, 15, 12, 0, 0, 0, time.UTC)

func daysAgo(d int) time.Time { return testNow.Add(-time.Duration(d) * 24 * time.Hour) }

// catalogue builds an in-memory catalogue and registers it as the global DB.
type catalogue struct {
	t       *testing.T
	db      *gorm.DB
	seq     int
	hashSeq int
}

func newCatalogue(t *testing.T) *catalogue {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: gormlogger.Default.LogMode(gormlogger.Silent)})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	if err := db.AutoMigrate(&models.Movie{}, &models.TVShow{}, &models.ProcessedLine{}, &models.MediaRating{}); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	if sqlDB, err := db.DB(); err == nil {
		sqlDB.SetMaxOpenConns(1)
	}
	database.SetDB(db)
	t.Cleanup(func() { database.SetDB(nil) })
	return &catalogue{t: t, db: db}
}

// movie creates a movie row with the given TMDB id and returns its row id.
func (c *catalogue) movie(tmdbID int) uint {
	c.seq++
	m := models.Movie{TMDBID: tmdbID, TMDBTitle: fmt.Sprintf("Movie %d", tmdbID), TMDBYear: 2000 + c.seq, CreatedAt: testNow, UpdatedAt: testNow}
	if err := c.db.Create(&m).Error; err != nil {
		c.t.Fatalf("create movie: %v", err)
	}
	return m.ID
}

// episode creates a TV show row (one per episode) for the given TMDB id.
func (c *catalogue) episode(tmdbID, season, episode int) uint {
	c.seq++
	s, e := season, episode
	ts := models.TVShow{TMDBID: tmdbID, TMDBTitle: fmt.Sprintf("Show %d", tmdbID), TMDBYear: 2010, Season: &s, Episode: &e, CreatedAt: testNow, UpdatedAt: testNow}
	if err := c.db.Create(&ts).Error; err != nil {
		c.t.Fatalf("create tvshow: %v", err)
	}
	return ts.ID
}

// line creates a processed line attached to a movie or TV show row.
func (c *catalogue) line(movieID, tvID *uint, state models.ProcessingState, created time.Time) uint {
	c.hashSeq++
	l := models.ProcessedLine{
		LineContent: "x", SourceName: "default", LineHash: fmt.Sprintf("h%d", c.hashSeq),
		TvgName: "n", GroupTitle: "g", ProcessedAt: testNow, ContentType: models.ContentTypeMovies,
		MovieID: movieID, TVShowID: tvID, State: state, CreatedAt: created, UpdatedAt: testNow,
	}
	if err := c.db.Create(&l).Error; err != nil {
		c.t.Fatalf("create line: %v", err)
	}
	return l.ID
}

func (c *catalogue) movieLine(tmdbID int, state models.ProcessingState, created time.Time) uint {
	id := c.movie(tmdbID)
	return c.line(&id, nil, state, created)
}

func (c *catalogue) showLine(tmdbID, ep int, created time.Time) uint {
	id := c.episode(tmdbID, 1, ep)
	return c.line(nil, &id, models.StateProcessed, created)
}

func (c *catalogue) rating(tmdbID int, score, votes *int, fetched *time.Time) {
	r := models.MediaRating{MediaType: models.MediaTypeMovie, TMDBID: tmdbID, TMDBScore: score, TMDBVotes: votes, TMDBFetchedAt: fetched}
	if err := c.db.Create(&r).Error; err != nil {
		c.t.Fatalf("create rating: %v", err)
	}
}

func at(t time.Time) *time.Time { return &t }

func key(c Candidate) string { return fmt.Sprintf("%s:%d", c.MediaType, c.TMDBID) }

func keys(cs []Candidate) []string {
	out := make([]string, len(cs))
	for i, c := range cs {
		out[i] = key(c)
	}
	return out
}

func equal(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestEligibleTitles_Eligibility(t *testing.T) {
	c := newCatalogue(t)

	c.movieLine(1, models.StateProcessed, daysAgo(40)) // eligible
	// possessed through another line of the same movie
	m2 := c.movie(2)
	c.line(&m2, nil, models.StateProcessed, daysAgo(40))
	c.line(&m2, nil, models.StateDownloaded, daysAgo(40))
	// possessed while downloading
	m3 := c.movie(3)
	c.line(&m3, nil, models.StateProcessed, daysAgo(40))
	c.line(&m3, nil, models.StateDownloading, daysAgo(40))
	// failed/cancelled lines do not make a title possessed
	m4 := c.movie(4)
	c.line(&m4, nil, models.StateProcessed, daysAgo(40))
	c.line(&m4, nil, models.StateFailed, daysAgo(40))
	c.line(&m4, nil, models.StateCancelled, daysAgo(40))
	// no processed line at all
	c.movieLine(5, models.StateFailed, daysAgo(40))
	// unmatched line contributes nothing
	c.line(nil, nil, models.StateProcessed, daysAgo(1))
	// series with an episode in progress
	s6a, s6b := c.episode(6, 1, 1), c.episode(6, 1, 2)
	c.line(nil, &s6a, models.StateProcessed, daysAgo(40))
	c.line(nil, &s6b, models.StateOrganizing, daysAgo(40))
	// eligible series
	c.showLine(7, 1, daysAgo(40))

	got, err := EligibleTitles(c.db, testNow)
	if err != nil {
		t.Fatal(err)
	}
	have := map[string]bool{}
	for _, cand := range got {
		have[key(cand)] = true
	}
	want := map[string]bool{"movie:1": true, "movie:4": true, "tv:7": true}
	if len(have) != len(want) {
		t.Fatalf("eligible = %v, want %v", keys(got), want)
	}
	for k := range want {
		if !have[k] {
			t.Errorf("%s should be eligible, got %v", k, keys(got))
		}
	}
}

func TestEligibleTitles_OneRowPerTitleWithRepresentativeAndRecent(t *testing.T) {
	c := newCatalogue(t)

	// A series with 40 episodes: one row, representative = newest created line.
	var newest uint
	for ep := 1; ep <= 40; ep++ {
		created := daysAgo(200 - ep)
		newest = c.showLine(10, ep, created)
	}
	// A movie offered by three sources.
	for i := 0; i < 3; i++ {
		c.movieLine(20, models.StateProcessed, daysAgo(60))
	}
	// A series whose newest episode arrived 2 days ago.
	c.showLine(30, 1, daysAgo(120))
	c.showLine(30, 2, daysAgo(2))
	// An old line re-processed today (processed_at is recent, created_at is not).
	old := c.movieLine(40, models.StateProcessed, daysAgo(90))
	if err := c.db.Model(&models.ProcessedLine{}).Where("id = ?", old).Update("processed_at", testNow).Error; err != nil {
		t.Fatal(err)
	}

	got, err := EligibleTitles(c.db, testNow)
	if err != nil {
		t.Fatal(err)
	}
	by := map[string]Candidate{}
	for _, cand := range got {
		if _, dup := by[key(cand)]; dup {
			t.Fatalf("%s appears twice", key(cand))
		}
		by[key(cand)] = cand
	}
	if len(by) != 4 {
		t.Fatalf("titles = %v, want 4", keys(got))
	}
	if by["tv:10"].LineID != newest || by["tv:10"].Recent() {
		t.Errorf("tv:10 = %+v, want representative line %d and not recent", by["tv:10"], newest)
	}
	if by["movie:20"].Recent() {
		t.Error("movie:20 must not be recent")
	}
	if !by["tv:30"].Recent() {
		t.Error("tv:30 got a new episode 2 days ago and must be recent")
	}
	if by["movie:40"].Recent() {
		t.Error("an old item re-processed today must not be recent")
	}
}

func TestEligibleTitles_CarriesStoredScore(t *testing.T) {
	c := newCatalogue(t)
	c.movieLine(1, models.StateProcessed, daysAgo(10))
	c.movieLine(2, models.StateProcessed, daysAgo(10))
	fetched := daysAgo(3)
	c.rating(1, ip(84), ip(1200), &fetched)

	got, err := EligibleTitles(c.db, testNow)
	if err != nil {
		t.Fatal(err)
	}
	by := map[string]Candidate{}
	for _, cand := range got {
		by[key(cand)] = cand
	}
	m1, m2 := by["movie:1"], by["movie:2"]
	if m1.TMDBScore == nil || *m1.TMDBScore != 84 || m1.TMDBVotes == nil || *m1.TMDBVotes != 1200 || m1.TMDBFetchedAt == nil {
		t.Errorf("movie:1 = %+v, want stored 84%% on 1200 votes with a fetch time", m1)
	}
	if m2.TMDBScore != nil || m2.TMDBFetchedAt != nil {
		t.Errorf("movie:2 = %+v, want unscored", m2)
	}
}

func TestBackfillSelection_PriorityOrder(t *testing.T) {
	c := newCatalogue(t)

	// Never fetched, old: bucket 1, newest line first (movie:2 created after movie:1).
	c.movieLine(1, models.StateProcessed, daysAgo(100))
	c.movieLine(2, models.StateProcessed, daysAgo(50))
	// Never fetched, recent: bucket 0 even though created before movie:4's id.
	c.showLine(3, 1, daysAgo(3))
	// Stale (45 and 60 days): bucket 2, oldest result first.
	c.movieLine(5, models.StateProcessed, daysAgo(200))
	c.rating(5, ip(70), ip(10), at(daysAgo(45)))
	c.movieLine(6, models.StateProcessed, daysAgo(200))
	c.rating(6, ip(70), ip(10), at(daysAgo(60)))
	// Fresh result (5 days) is excluded.
	c.movieLine(7, models.StateProcessed, daysAgo(200))
	c.rating(7, ip(70), ip(10), at(daysAgo(5)))
	// "No data" stored 10 days ago is excluded too.
	c.movieLine(8, models.StateProcessed, daysAgo(200))
	c.rating(8, nil, nil, at(daysAgo(10)))
	// Owned title is excluded.
	c.movieLine(9, models.StateDownloaded, daysAgo(1))

	got, total, err := BackfillSelection(c.db, testNow, 100)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"tv:3", "movie:2", "movie:1", "movie:6", "movie:5"}
	if !equal(keys(got), want) {
		t.Errorf("selection = %v, want %v", keys(got), want)
	}
	if total != 5 {
		t.Errorf("total = %d, want 5", total)
	}
}

func TestBackfillSelection_RecentTitlesComeBeforeNewerIDs(t *testing.T) {
	c := newCatalogue(t)
	// Line ids ascend: the old title is inserted last but is not recent.
	c.showLine(1, 1, daysAgo(2))
	c.movieLine(2, models.StateProcessed, daysAgo(300))

	got, _, err := BackfillSelection(c.db, testNow, 10)
	if err != nil {
		t.Fatal(err)
	}
	if want := []string{"tv:1", "movie:2"}; !equal(keys(got), want) {
		t.Errorf("selection = %v, want %v", keys(got), want)
	}
}

func TestBackfillSelection_LimitCapsSelectionButNotTotal(t *testing.T) {
	c := newCatalogue(t)
	for i := 1; i <= 5; i++ {
		c.movieLine(i, models.StateProcessed, daysAgo(100-i))
	}
	got, total, err := BackfillSelection(c.db, testNow, 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || total != 5 {
		t.Errorf("got %d titles, total %d; want 2 and 5", len(got), total)
	}
}

func TestBackfillSelection_OneRowPerSeries(t *testing.T) {
	c := newCatalogue(t)
	for ep := 1; ep <= 40; ep++ {
		c.showLine(10, ep, daysAgo(100))
	}
	got, total, err := BackfillSelection(c.db, testNow, 100)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || total != 1 {
		t.Errorf("got %d rows, total %d; want one lookup for the series", len(got), total)
	}
}

// --- genres and year of the representative line --------------------------------

func candidateByID(t *testing.T, cands []Candidate, mediaType string, tmdbID int) Candidate {
	t.Helper()
	for _, c := range cands {
		if c.MediaType == mediaType && c.TMDBID == tmdbID {
			return c
		}
	}
	t.Fatalf("no candidate %s %d in %+v", mediaType, tmdbID, cands)
	return Candidate{}
}

func TestEligibleTitles_CarriesGenresAndYearOfAMovie(t *testing.T) {
	c := newCatalogue(t)
	id := c.movie(603)
	if err := c.db.Model(&models.Movie{}).Where("id = ?", id).
		Updates(map[string]any{"tmdb_genres": "Action, Science Fiction", "tmdb_year": 1999}).Error; err != nil {
		t.Fatal(err)
	}
	c.line(&id, nil, models.StateProcessed, daysAgo(20))

	cands, err := EligibleTitles(c.db, testNow)
	if err != nil {
		t.Fatal(err)
	}
	if len(cands) != 1 {
		t.Fatalf("%d candidates, want 1", len(cands))
	}
	got := cands[0]
	if got.Genres == nil || *got.Genres != "Action, Science Fiction" || got.Year != 1999 {
		t.Errorf("genres/year = %v / %d, want %q / 1999", got.Genres, got.Year, "Action, Science Fiction")
	}
}

// A series has one row per episode: the title takes the genres and year of the
// row behind its representative (newest) line, and appears once.
func TestEligibleTitles_SeriesUsesTheRepresentativeEpisodeRow(t *testing.T) {
	c := newCatalogue(t)
	first, second, third := c.episode(1399, 1, 1), c.episode(1399, 1, 2), c.episode(1399, 1, 3)
	for id, row := range map[uint]map[string]any{
		first:  {"tmdb_genres": "Old Genre", "tmdb_year": 2001},
		second: {"tmdb_genres": "Drama, Sci-Fi & Fantasy", "tmdb_year": 2011},
		third:  {"tmdb_genres": "Drama, Sci-Fi & Fantasy", "tmdb_year": 2011},
	} {
		if err := c.db.Model(&models.TVShow{}).Where("id = ?", id).Updates(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	c.line(nil, &first, models.StateProcessed, daysAgo(30))
	c.line(nil, &second, models.StateProcessed, daysAgo(29))
	c.line(nil, &third, models.StateProcessed, daysAgo(28)) // newest: representative

	cands, err := EligibleTitles(c.db, testNow)
	if err != nil {
		t.Fatal(err)
	}
	if len(cands) != 1 {
		t.Fatalf("%d candidates for one series, want 1: %+v", len(cands), cands)
	}
	got := cands[0]
	if got.MediaType != models.MediaTypeTV || got.Genres == nil || *got.Genres != "Drama, Sci-Fi & Fantasy" || got.Year != 2011 {
		t.Errorf("candidate = %+v (genres %v), want the genres and year of the newest episode row", got, got.Genres)
	}
}

func TestEligibleTitles_NoGenreAndYearZero(t *testing.T) {
	c := newCatalogue(t)
	noGenre := c.movie(1) // no genres stored
	c.line(&noGenre, nil, models.StateProcessed, daysAgo(10))
	noYear := c.movie(2)
	if err := c.db.Model(&models.Movie{}).Where("id = ?", noYear).
		Updates(map[string]any{"tmdb_genres": "Drama", "tmdb_year": 0}).Error; err != nil {
		t.Fatal(err)
	}
	c.line(&noYear, nil, models.StateProcessed, daysAgo(10))

	cands, err := EligibleTitles(c.db, testNow)
	if err != nil {
		t.Fatal(err)
	}
	if len(cands) != 2 {
		t.Fatalf("%d candidates, want 2", len(cands))
	}
	if g := candidateByID(t, cands, models.MediaTypeMovie, 1); g.Genres != nil || g.Year == 0 {
		t.Errorf("title without genre = %+v, want nil genres and its stored year", g)
	}
	if g := candidateByID(t, cands, models.MediaTypeMovie, 2); g.Genres == nil || *g.Genres != "Drama" || g.Year != 0 {
		t.Errorf("title with year 0 = %+v, want genres kept and year 0", g)
	}
}

// The extra join must not change which titles are eligible, nor their scores.
func TestEligibleTitles_FacetsJoinKeepsRowsAndScores(t *testing.T) {
	c := newCatalogue(t)
	a := c.movie(10)
	c.line(&a, nil, models.StateProcessed, daysAgo(2))
	c.line(&a, nil, models.StateProcessed, daysAgo(1)) // two lines, still one title
	owned := c.movie(11)
	c.line(&owned, nil, models.StateProcessed, daysAgo(2))
	c.line(&owned, nil, models.StateDownloaded, daysAgo(2))
	score, votes := 77, 1234
	if err := c.db.Create(&models.MediaRating{MediaType: models.MediaTypeMovie, TMDBID: 10, TMDBScore: &score, TMDBVotes: &votes}).Error; err != nil {
		t.Fatal(err)
	}

	cands, err := EligibleTitles(c.db, testNow)
	if err != nil {
		t.Fatal(err)
	}
	if len(cands) != 1 || cands[0].TMDBID != 10 {
		t.Fatalf("candidates = %+v, want only title 10", cands)
	}
	if cands[0].TMDBScore == nil || *cands[0].TMDBScore != 77 || cands[0].TMDBVotes == nil || *cands[0].TMDBVotes != 1234 {
		t.Errorf("score = %v / %v, want 77 / 1234", cands[0].TMDBScore, cands[0].TMDBVotes)
	}
	if !cands[0].Recent() {
		t.Errorf("title processed yesterday must stay recent")
	}
}
