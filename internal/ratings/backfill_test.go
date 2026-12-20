package ratings

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/circuitbreaker"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/models"
)

// backfillService builds a Service on the catalogue's database with a fake
// TMDB source, a fixed clock and a MDBList setup that fails the test if used.
func backfillService(t *testing.T, src TMDBSource) *Service {
	t.Helper()
	s := NewService(func() TMDBSource { return src })
	s.now = func() time.Time { return testNow }
	s.apiKey = func() string {
		t.Error("the backfill must not read the MDBList key")
		return ""
	}
	s.newRT = func(string) RTSource {
		t.Error("the backfill must not build an MDBList client")
		return nil
	}
	return s
}

// scriptedTMDB answers per TMDB id: an error, or the shared score.
type scriptedTMDB struct {
	fakeTMDB
	errs  map[int]error
	asked []int
}

func (f *scriptedTMDB) GetMovieDetails(id int) (*tmdb.MovieDetails, error) {
	f.asked = append(f.asked, id)
	if err := f.errs[id]; err != nil {
		return nil, err
	}
	return &tmdb.MovieDetails{ID: id, VoteAverage: f.average, VoteCount: f.votes}, nil
}

func (f *scriptedTMDB) GetTVShowDetails(id int) (*tmdb.TVShowDetails, error) {
	f.asked = append(f.asked, id)
	if err := f.errs[id]; err != nil {
		return nil, err
	}
	return &tmdb.TVShowDetails{ID: id, VoteAverage: f.average, VoteCount: f.votes}, nil
}

func seedMovies(c *catalogue, n int) {
	for i := 1; i <= n; i++ {
		// Higher tmdb id = created later = looked up first.
		c.movieLine(i, models.StateProcessed, daysAgo(100-i))
	}
}

func (c *catalogue) storedRatings(t *testing.T) map[int]models.MediaRating {
	t.Helper()
	var rows []models.MediaRating
	if err := c.db.Find(&rows).Error; err != nil {
		t.Fatal(err)
	}
	out := map[int]models.MediaRating{}
	for i := range rows {
		out[rows[i].TMDBID] = rows[i]
	}
	return out
}

func TestBackfill_StopsAtTitleCap(t *testing.T) {
	c := newCatalogue(t)
	seedMovies(c, 5)
	src := &scriptedTMDB{fakeTMDB: fakeTMDB{average: 7.5, votes: 100}}
	s := backfillService(t, src)

	stats, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 2, Budget: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	if stats.Selected != 2 || stats.Scored != 2 || stats.Remaining != 3 || stats.StopReason != "max_titles" {
		t.Errorf("stats = %+v, want 2 selected, 2 scored, 3 remaining, max_titles", stats)
	}
	if len(src.asked) != 2 || src.asked[0] != 5 || src.asked[1] != 4 {
		t.Errorf("looked up %v, want the two most recent titles [5 4]", src.asked)
	}
	if got := len(c.storedRatings(t)); got != 2 {
		t.Errorf("stored rows = %d, want 2", got)
	}
}

func TestBackfill_StopsAtTimeBudget(t *testing.T) {
	titles := make([]Candidate, 10)
	for i := range titles {
		titles[i] = Candidate{MediaType: models.MediaTypeMovie, TMDBID: i + 1}
	}
	clock := testNow
	calls := 0
	refresh := func(string, int) (*Score, error) {
		calls++
		clock = clock.Add(time.Minute) // each lookup "takes" a minute
		return &Score{Percent: 80}, nil
	}

	stats := runBackfill(context.Background(), titles, refresh, func() time.Time { return clock },
		BackfillConfig{MaxTitles: 100, Budget: 3 * time.Minute})

	if calls != 3 || stats.Scored != 3 || stats.StopReason != "budget" {
		t.Errorf("calls=%d stats=%+v, want 3 lookups then budget", calls, stats)
	}
}

func TestBackfill_ContinuesAfterAFailedLookup(t *testing.T) {
	c := newCatalogue(t)
	seedMovies(c, 3) // looked up in the order 3, 2, 1
	src := &scriptedTMDB{
		fakeTMDB: fakeTMDB{average: 6.0, votes: 50},
		errs:     map[int]error{2: errors.New("network down")},
	}
	s := backfillService(t, src)

	stats, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 10, Budget: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	if stats.Scored != 2 || stats.Failed != 1 || stats.Remaining != 1 || stats.StopReason != "done" {
		t.Errorf("stats = %+v, want 2 scored, 1 failed, 1 remaining, done", stats)
	}
	stored := c.storedRatings(t)
	if _, ok := stored[2]; ok {
		t.Error("a failed lookup must store nothing, not a \"no data\" row")
	}
	if len(stored) != 2 {
		t.Errorf("stored rows = %d, want 2", len(stored))
	}
}

func TestBackfill_RateLimitEndsTheStep(t *testing.T) {
	c := newCatalogue(t)
	seedMovies(c, 4) // order 4, 3, 2, 1
	src := &scriptedTMDB{
		fakeTMDB: fakeTMDB{average: 6.0, votes: 50},
		errs:     map[int]error{3: fmt.Errorf("details: %w", tmdb.ErrRateLimited)},
	}
	s := backfillService(t, src)

	stats, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 10, Budget: time.Hour})
	if err != nil {
		t.Fatalf("a rate limit must not fail the run: %v", err)
	}
	if stats.StopReason != "rate_limited" || stats.Scored != 1 || len(src.asked) != 2 {
		t.Errorf("stats = %+v asked = %v, want the step to end after the rate-limited title", stats, src.asked)
	}
	if _, ok := c.storedRatings(t)[3]; ok {
		t.Error("the rate-limited title must not be stored")
	}
}

func TestBackfill_OpenCircuitEndsTheStep(t *testing.T) {
	titles := []Candidate{
		{MediaType: models.MediaTypeMovie, TMDBID: 1},
		{MediaType: models.MediaTypeMovie, TMDBID: 2},
	}
	calls := 0
	refresh := func(string, int) (*Score, error) {
		calls++
		return nil, circuitbreaker.ErrOpenState
	}
	stats := runBackfill(context.Background(), titles, refresh, time.Now, BackfillConfig{MaxTitles: 10})
	if calls != 1 || stats.StopReason != "rate_limited" {
		t.Errorf("calls=%d stats=%+v, want the step to end on the first open-circuit error", calls, stats)
	}
}

func TestBackfill_ZeroVotesIsStoredAsNoData(t *testing.T) {
	c := newCatalogue(t)
	seedMovies(c, 1)
	src := &scriptedTMDB{fakeTMDB: fakeTMDB{average: 0, votes: 0}}
	s := backfillService(t, src)

	stats, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 10, Budget: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	if stats.NoData != 1 || stats.Scored != 0 || stats.Remaining != 0 {
		t.Errorf("stats = %+v, want one \"no data\" title and nothing remaining", stats)
	}
	row := c.storedRatings(t)[1]
	if row.TMDBScore != nil || row.TMDBFetchedAt == nil {
		t.Errorf("row = %+v, want no score and a fetch time", row)
	}

	// Not selected again before it ages out.
	again, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 10, Budget: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	if again.Selected != 0 {
		t.Errorf("second run selected %d titles, want 0", again.Selected)
	}
}

func TestBackfill_NothingToScoreMakesNoRequest(t *testing.T) {
	c := newCatalogue(t)
	c.movieLine(1, models.StateProcessed, daysAgo(100))
	c.rating(1, ip(80), ip(10), at(daysAgo(5)))
	src := &scriptedTMDB{fakeTMDB: fakeTMDB{average: 6.0, votes: 50}}
	s := backfillService(t, src)

	stats, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 10, Budget: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	if len(src.asked) != 0 || stats.Selected != 0 || stats.StopReason != "done" {
		t.Errorf("asked=%v stats=%+v, want no TMDB request", src.asked, stats)
	}
}

func TestBackfill_LeavesRottenTomatoesAlone(t *testing.T) {
	c := newCatalogue(t)
	c.movieLine(1, models.StateProcessed, daysAgo(100))
	crit, mdb := 91, daysAgo(2)
	r := models.MediaRating{MediaType: models.MediaTypeMovie, TMDBID: 1, RTCriticsScore: &crit, MDBListFetchedAt: &mdb}
	if err := c.db.Create(&r).Error; err != nil {
		t.Fatal(err)
	}
	src := &scriptedTMDB{fakeTMDB: fakeTMDB{average: 8.0, votes: 900}}
	s := backfillService(t, src)

	if _, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 10, Budget: time.Hour}); err != nil {
		t.Fatal(err)
	}
	row := c.storedRatings(t)[1]
	if row.TMDBScore == nil || *row.TMDBScore != 80 {
		t.Errorf("TMDB score = %v, want 80", row.TMDBScore)
	}
	if row.RTCriticsScore == nil || *row.RTCriticsScore != 91 || row.MDBListFetchedAt == nil || !row.MDBListFetchedAt.Equal(mdb) {
		t.Errorf("Rotten Tomatoes data changed: %+v", row)
	}
}

func TestBackfill_InterruptedRunKeepsResultsAndResumes(t *testing.T) {
	c := newCatalogue(t)
	seedMovies(c, 5) // order 5, 4, 3, 2, 1
	src := &scriptedTMDB{fakeTMDB: fakeTMDB{average: 7.0, votes: 80}}
	s := backfillService(t, src)

	ctx, cancel := context.WithCancel(context.Background())
	titles, total, err := BackfillSelection(c.db, testNow, 10)
	if err != nil || total != 5 {
		t.Fatalf("selection: %v total=%d", err, total)
	}
	done := 0
	stats := runBackfill(ctx, titles, func(mt string, id int) (*Score, error) {
		score, err := s.RefreshTMDB(mt, id)
		done++
		if done == 2 {
			cancel() // the job is killed after the second title
		}
		return score, err
	}, s.now, BackfillConfig{MaxTitles: 10})

	if stats.StopReason != "canceled" || stats.Scored != 2 {
		t.Fatalf("stats = %+v, want 2 scored then canceled", stats)
	}
	if got := len(c.storedRatings(t)); got != 2 {
		t.Fatalf("stored rows after the interruption = %d, want 2", got)
	}

	src.asked = nil
	second, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 10, Budget: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	if second.Scored != 3 || len(src.asked) != 3 {
		t.Errorf("second run stats=%+v asked=%v, want only the 3 remaining titles", second, src.asked)
	}
	for _, id := range src.asked {
		if id == 5 || id == 4 {
			t.Errorf("title %d was fetched again", id)
		}
	}
}

func TestBackfill_TMDBUnavailableEndsTheStep(t *testing.T) {
	c := newCatalogue(t)
	seedMovies(c, 2)
	s := NewService(func() TMDBSource { return nil })
	s.now = func() time.Time { return testNow }

	stats, err := s.BackfillTMDB(context.Background(), BackfillConfig{MaxTitles: 10, Budget: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	if stats.StopReason != "unavailable" {
		t.Errorf("stats = %+v, want unavailable", stats)
	}
}
