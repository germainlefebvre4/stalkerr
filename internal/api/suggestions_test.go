package api

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"net/http/httptest"
	"slices"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/ratings"
	"github.com/glefebvre/stalkeer/internal/settings"
	"gorm.io/gorm"
)

var suggestionsTestNow = time.Date(2026, 6, 15, 12, 0, 0, 0, time.UTC)

func sgDaysAgo(d int) time.Time { return suggestionsTestNow.Add(-time.Duration(d) * 24 * time.Hour) }

// --- ranking unit tests -------------------------------------------------------

func cand(mediaType string, id, score, votes int) ratings.Candidate {
	s, v := score, votes
	return ratings.Candidate{MediaType: mediaType, TMDBID: id, LineID: uint(id), TMDBScore: &s, TMDBVotes: &v}
}

func TestRankSuggestions_FewVotesDoNotDominate(t *testing.T) {
	// Filler titles pin the median vote count at 300 and the mean near 6.5.
	cands := []ratings.Candidate{
		cand(models.MediaTypeMovie, 1, 92, 14),  // 9.2 on 14 votes
		cand(models.MediaTypeMovie, 2, 84, 600), // 8.4 on 600 votes
	}
	for i := 0; i < 9; i++ {
		cands = append(cands, cand(models.MediaTypeMovie, 100+i, 65, 300))
	}

	ranked, _ := rankSuggestions(cands)

	pos := map[int]int{}
	for i, r := range ranked {
		pos[r.cand.TMDBID] = i
	}
	if pos[2] >= pos[1] {
		t.Fatalf("600-vote title must rank before the 14-vote one: ranks %v", pos)
	}
	// C is the mean score of all eleven titles, m their median vote count (300).
	c := (9.2 + 8.4 + 9*6.5) / 11
	want := 14.0/314.0*9.2 + 300.0/314.0*c
	for _, r := range ranked {
		if r.cand.TMDBID == 1 && math.Abs(r.weight-want) > 1e-9 {
			t.Errorf("weighted rating of the 14-vote title = %.4f, want %.4f", r.weight, want)
		}
	}
}

func TestRankSuggestions_PriorsArePerMediaType(t *testing.T) {
	// Movies are heavily voted, series barely: pooled priors would crush the series.
	var cands []ratings.Candidate
	for i := 0; i < 5; i++ {
		cands = append(cands, cand(models.MediaTypeMovie, 10+i, 70, 5000), cand(models.MediaTypeTV, 50+i, 70, 40))
	}
	cands = append(cands, cand(models.MediaTypeTV, 99, 90, 40)) // exactly the series median

	ranked, cov := rankSuggestions(cands)

	for _, r := range ranked {
		if r.cand.MediaType != models.MediaTypeTV || r.cand.TMDBID != 99 {
			continue
		}
		// v == m == 40 for series, so WR is the midpoint of R=9.0 and C of the series only.
		var sum float64
		n := 0
		for _, o := range ranked {
			if o.cand.MediaType == models.MediaTypeTV {
				sum += float64(o.score) / 10
				n++
			}
		}
		want := 0.5*9.0 + 0.5*(sum/float64(n))
		if math.Abs(r.weight-want) > 1e-9 {
			t.Errorf("series weighted rating = %v, want %v (series-only priors)", r.weight, want)
		}
	}
	if cov[models.MediaTypeMovie].scored != 5 || cov[models.MediaTypeTV].scored != 6 {
		t.Errorf("coverage = %+v / %+v", cov[models.MediaTypeMovie], cov[models.MediaTypeTV])
	}
}

func TestRankSuggestions_UnscoredAndZeroVotesAreNotRanked(t *testing.T) {
	zero := 0
	s := 80
	cands := []ratings.Candidate{
		cand(models.MediaTypeMovie, 1, 80, 100),
		{MediaType: models.MediaTypeMovie, TMDBID: 2, LineID: 2},                                  // never scored
		{MediaType: models.MediaTypeMovie, TMDBID: 3, LineID: 3, TMDBScore: &s, TMDBVotes: &zero}, // zero votes
	}
	ranked, cov := rankSuggestions(cands)
	if len(ranked) != 1 || ranked[0].cand.TMDBID != 1 {
		t.Fatalf("ranked = %+v, want only title 1", ranked)
	}
	if c := cov[models.MediaTypeMovie]; c.eligible != 3 || c.scored != 1 {
		t.Errorf("coverage = %+v, want 1 scored of 3 eligible", c)
	}
}

func TestRankSuggestions_TotalOrderOnTies(t *testing.T) {
	cands := []ratings.Candidate{
		cand(models.MediaTypeTV, 5, 80, 100),
		cand(models.MediaTypeMovie, 9, 80, 100),
		cand(models.MediaTypeMovie, 3, 80, 100),
		cand(models.MediaTypeMovie, 7, 80, 250), // same score, more votes: higher WR
	}
	first, _ := rankSuggestions(cands)
	// Reverse the input: the order must not depend on it.
	rev := make([]ratings.Candidate, len(cands))
	for i, c := range cands {
		rev[len(cands)-1-i] = c
	}
	second, _ := rankSuggestions(rev)
	for i := range first {
		if first[i].cand.TMDBID != second[i].cand.TMDBID || first[i].cand.MediaType != second[i].cand.MediaType {
			t.Fatalf("order depends on input at %d: %v vs %v", i, first[i].cand, second[i].cand)
		}
	}
	if first[0].cand.TMDBID != 7 {
		t.Errorf("most voted title must come first among equal scores, got %+v", first[0].cand)
	}
}

// --- handler tests ------------------------------------------------------------

type sgSeed struct {
	t  *testing.T
	db *gorm.DB
	n  int
}

func newSuggestionsSeed(t *testing.T) *sgSeed {
	t.Helper()
	suggestionsNow = func() time.Time { return suggestionsTestNow }
	t.Cleanup(func() { suggestionsNow = time.Now })
	return &sgSeed{t: t, db: setupTestDB(t)}
}

func (s *sgSeed) line(movieID, tvID *uint, state models.ProcessingState, created time.Time) uint {
	s.n++
	l := models.ProcessedLine{
		LineContent: "x", SourceName: "default", LineHash: fmt.Sprintf("sg%d", s.n), TvgName: "n", GroupTitle: "g",
		ProcessedAt: suggestionsTestNow, ContentType: models.ContentTypeMovies, MovieID: movieID, TVShowID: tvID,
		State: state, CreatedAt: created, UpdatedAt: suggestionsTestNow,
	}
	if err := s.db.Create(&l).Error; err != nil {
		s.t.Fatal(err)
	}
	return l.ID
}

func (s *sgSeed) movie(tmdbID int, title string) uint {
	s.n++
	m := models.Movie{TMDBID: tmdbID, TMDBTitle: title, TMDBYear: 1990 + s.n}
	if err := s.db.Create(&m).Error; err != nil {
		s.t.Fatal(err)
	}
	return m.ID
}

func (s *sgSeed) episode(tmdbID, ep int, title string) uint {
	s.n++
	season, e := 1, ep
	m := models.TVShow{TMDBID: tmdbID, TMDBTitle: title, TMDBYear: 2015, Season: &season, Episode: &e}
	if err := s.db.Create(&m).Error; err != nil {
		s.t.Fatal(err)
	}
	return m.ID
}

// scoredMovie adds a processed movie line and its stored TMDB score.
func (s *sgSeed) scoredMovie(tmdbID int, title string, score, votes int, created time.Time) uint {
	id := s.movie(tmdbID, title)
	line := s.line(&id, nil, models.StateProcessed, created)
	s.rate(models.MediaTypeMovie, tmdbID, score, votes)
	return line
}

func (s *sgSeed) rate(mediaType string, tmdbID, score, votes int) {
	fetched := suggestionsTestNow.Add(-time.Hour)
	r := models.MediaRating{MediaType: mediaType, TMDBID: tmdbID, TMDBScore: &score, TMDBVotes: &votes, TMDBFetchedAt: &fetched}
	if err := s.db.Create(&r).Error; err != nil {
		s.t.Fatal(err)
	}
}

type suggestionsBody struct {
	Data       []SuggestionEntry   `json:"data"`
	Total      int64               `json:"total"`
	Limit      int                 `json:"limit"`
	Offset     int                 `json:"offset"`
	TotalPages int                 `json:"total_pages"`
	Coverage   SuggestionsCoverage `json:"coverage"`
	Library    SuggestionsLibrary  `json:"library"`
	Facets     SuggestionsFacets   `json:"facets"`
}

func getSuggestions(t *testing.T, server *Server, query string) (code int, body suggestionsBody, raw string) {
	t.Helper()
	req, err := http.NewRequest("GET", "/api/v1/suggestions"+query, http.NoBody)
	if err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)
	if w.Code == http.StatusOK {
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatalf("decode: %v: %s", err, w.Body.String())
		}
	}
	return w.Code, body, w.Body.String()
}

func tmdbIDs(entries []SuggestionEntry) []int {
	out := make([]int, len(entries))
	for i := range entries {
		out[i] = entries[i].TMDBID
	}
	return out
}

func sameInts(a, b []int) bool {
	return slices.Equal(a, b)
}

//nolint:gocyclo // one scenario table, kept linear for readability
func TestSuggestions_EligibilityAndOneEntryPerTitle(t *testing.T) {
	s := newSuggestionsSeed(t)

	// Eligible movie, three lines from three sources.
	m1 := s.movie(1, "Eligible")
	s.line(&m1, nil, models.StateProcessed, sgDaysAgo(40))
	s.line(&m1, nil, models.StateProcessed, sgDaysAgo(30))
	newest := s.line(&m1, nil, models.StateProcessed, sgDaysAgo(20))
	s.rate(models.MediaTypeMovie, 1, 80, 500)
	// Owned through another line.
	m2 := s.movie(2, "Owned")
	s.line(&m2, nil, models.StateProcessed, sgDaysAgo(40))
	s.line(&m2, nil, models.StateDownloaded, sgDaysAgo(40))
	s.rate(models.MediaTypeMovie, 2, 90, 900)
	// Series with one episode downloading.
	e3a, e3b := s.episode(3, 1, "Busy Show"), s.episode(3, 2, "Busy Show")
	s.line(nil, &e3a, models.StateProcessed, sgDaysAgo(40))
	s.line(nil, &e3b, models.StateDownloading, sgDaysAgo(40))
	s.rate(models.MediaTypeTV, 3, 90, 900)
	// Only failed/cancelled besides processed: still eligible.
	m4 := s.movie(4, "Failed Elsewhere")
	s.line(&m4, nil, models.StateProcessed, sgDaysAgo(40))
	s.line(&m4, nil, models.StateFailed, sgDaysAgo(40))
	s.line(&m4, nil, models.StateCancelled, sgDaysAgo(40))
	s.rate(models.MediaTypeMovie, 4, 70, 300)
	// Unmatched processed line.
	s.line(nil, nil, models.StateProcessed, sgDaysAgo(1))
	// Series with 40 eligible episodes.
	var lastEp uint
	for ep := 1; ep <= 40; ep++ {
		id := s.episode(5, ep, "Long Show")
		lastEp = s.line(nil, &id, models.StateProcessed, sgDaysAgo(300-ep))
	}
	s.rate(models.MediaTypeTV, 5, 85, 2000)

	code, body, raw := getSuggestions(t, NewServer(), "")
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	got := map[int]SuggestionEntry{}
	for _, e := range body.Data {
		if _, dup := got[e.TMDBID]; dup {
			t.Errorf("title %d appears twice", e.TMDBID)
		}
		got[e.TMDBID] = e
	}
	if len(got) != 3 || got[1].TMDBID == 0 || got[4].TMDBID == 0 || got[5].TMDBID == 0 {
		t.Fatalf("suggested titles = %v, want 1, 4 and 5", tmdbIDs(body.Data))
	}
	if got[1].Item.ID != newest {
		t.Errorf("movie 1 representative = %d, want its newest processed line %d", got[1].Item.ID, newest)
	}
	if got[5].Item.ID != lastEp || got[5].MediaType != models.MediaTypeTV {
		t.Errorf("series representative = %d (%s), want %d (tv)", got[5].Item.ID, got[5].MediaType, lastEp)
	}
	if got[1].Item.Movie == nil || got[1].Item.Movie.TMDBTitle != "Eligible" {
		t.Errorf("item must carry its movie: %+v", got[1].Item)
	}
	if got[1].Score != 80 || got[1].Votes != 500 || got[1].WeightedRating <= 0 {
		t.Errorf("entry fields = %+v", got[1])
	}
	if body.Coverage.Eligible != 3 || body.Coverage.Scored != 3 {
		t.Errorf("coverage = %+v, want 3 of 3", body.Coverage)
	}
}

func TestSuggestions_DefaultShapeAndEmptyWhenNothingScored(t *testing.T) {
	s := newSuggestionsSeed(t)
	m := s.movie(1, "Unscored")
	s.line(&m, nil, models.StateProcessed, sgDaysAgo(10))

	code, body, raw := getSuggestions(t, NewServer(), "")
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.Total != 0 || len(body.Data) != 0 || body.Limit != defaultLimit || body.Offset != 0 || body.TotalPages != 0 {
		t.Errorf("body = %+v, want an empty first page", body)
	}
	if body.Coverage.Scored != 0 || body.Coverage.Eligible != 1 {
		t.Errorf("coverage = %+v, want 0 scored of 1", body.Coverage)
	}
	var generic map[string]json.RawMessage
	if err := json.Unmarshal([]byte(raw), &generic); err != nil {
		t.Fatal(err)
	}
	if string(generic["data"]) != "[]" {
		t.Errorf("data = %s, want []", generic["data"])
	}
}

func TestSuggestions_TypeFilterAndInvalidType(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.scoredMovie(1, "A Movie", 80, 100, sgDaysAgo(10))
	id := s.episode(2, 1, "A Show")
	s.line(nil, &id, models.StateProcessed, sgDaysAgo(10))
	s.rate(models.MediaTypeTV, 2, 80, 100)
	server := NewServer()

	_, movies, _ := getSuggestions(t, server, "?type=movie")
	if movies.Total != 1 || movies.Data[0].MediaType != models.MediaTypeMovie {
		t.Errorf("type=movie = %+v", movies)
	}
	if movies.Coverage.Eligible != 1 {
		t.Errorf("movie coverage = %+v, want to count movies only", movies.Coverage)
	}
	_, shows, _ := getSuggestions(t, server, "?type=tv")
	if shows.Total != 1 || shows.Data[0].MediaType != models.MediaTypeTV {
		t.Errorf("type=tv = %+v", shows)
	}
	_, all, _ := getSuggestions(t, server, "?type=all")
	if all.Total != 2 || all.Coverage.Eligible != 2 {
		t.Errorf("type=all = %+v", all)
	}

	code, _, raw := getSuggestions(t, server, "?type=anime")
	if code != http.StatusBadRequest {
		t.Fatalf("type=anime status = %d, want 400: %s", code, raw)
	}
	var errBody ErrorResponse
	if err := json.Unmarshal([]byte(raw), &errBody); err != nil {
		t.Fatal(err)
	}
	if errBody.Error != "invalid_type" {
		t.Errorf("error code = %q, want invalid_type", errBody.Error)
	}
}

func TestSuggestions_PriorsDoNotDependOnTheTypeFilter(t *testing.T) {
	s := newSuggestionsSeed(t)
	for i := 0; i < 4; i++ {
		s.scoredMovie(10+i, fmt.Sprintf("Movie %d", i), 70, 4000, sgDaysAgo(10))
	}
	for i := 0; i < 3; i++ {
		id := s.episode(50+i, 1, fmt.Sprintf("Show %d", i))
		s.line(nil, &id, models.StateProcessed, sgDaysAgo(10))
		s.rate(models.MediaTypeTV, 50+i, 60+10*i, 30+i)
	}
	server := NewServer()

	_, all, _ := getSuggestions(t, server, "?type=all&limit=100")
	_, tv, _ := getSuggestions(t, server, "?type=tv&limit=100")
	wr := map[int]float64{}
	for _, e := range all.Data {
		wr[e.TMDBID] = e.WeightedRating
	}
	if len(tv.Data) != 3 {
		t.Fatalf("tv entries = %d, want 3", len(tv.Data))
	}
	for _, e := range tv.Data {
		if wr[e.TMDBID] != e.WeightedRating {
			t.Errorf("title %d: WR %v under type=tv, %v under type=all", e.TMDBID, e.WeightedRating, wr[e.TMDBID])
		}
	}
}

func TestSuggestions_RecentZone(t *testing.T) {
	s := newSuggestionsSeed(t)

	// Series first seen months ago, new episode 2 days ago.
	e1, e2 := s.episode(1, 1, "Returning Show"), s.episode(1, 2, "Returning Show")
	s.line(nil, &e1, models.StateProcessed, sgDaysAgo(120))
	s.line(nil, &e2, models.StateProcessed, sgDaysAgo(2))
	s.rate(models.MediaTypeTV, 1, 80, 400)
	// Old item re-processed today: created long ago.
	old := s.scoredMovie(2, "Old Movie", 90, 900, sgDaysAgo(90))
	s.db.Model(&models.ProcessedLine{}).Where("id = ?", old).Update("processed_at", suggestionsTestNow)
	// Brand new movie.
	s.scoredMovie(3, "New Movie", 70, 300, sgDaysAgo(1))
	server := NewServer()

	_, recent, _ := getSuggestions(t, server, "?recent=true")
	if got := tmdbIDs(recent.Data); len(got) != 2 {
		t.Fatalf("recent = %v, want the returning show and the new movie only", got)
	}
	for _, e := range recent.Data {
		if e.TMDBID == 2 {
			t.Error("a re-processed old item must not make its title recent")
		}
	}

	_, full, _ := getSuggestions(t, server, "?recent=false&limit=100")
	if full.Total != 3 {
		t.Fatalf("full list total = %d, want 3", full.Total)
	}
	fullWR := map[int]float64{}
	for _, e := range full.Data {
		fullWR[e.TMDBID] = e.WeightedRating
	}
	for _, e := range recent.Data {
		if fullWR[e.TMDBID] != e.WeightedRating {
			t.Errorf("title %d: recent WR %v != full WR %v", e.TMDBID, e.WeightedRating, fullWR[e.TMDBID])
		}
	}
	// Coverage ignores `recent`.
	if recent.Coverage != full.Coverage {
		t.Errorf("coverage differs with recent: %+v vs %+v", recent.Coverage, full.Coverage)
	}

	if code, _, _ := getSuggestions(t, server, "?recent=maybe"); code != http.StatusBadRequest {
		t.Errorf("recent=maybe status = %d, want 400", code)
	}
}

func TestSuggestions_PaginationIsStable(t *testing.T) {
	s := newSuggestionsSeed(t)
	// Many equal ratings: ties must still page deterministically.
	for i := 1; i <= 25; i++ {
		s.scoredMovie(i, fmt.Sprintf("Movie %d", i), 75, 200, sgDaysAgo(10))
	}
	server := NewServer()

	seen := map[int]bool{}
	var order []int
	for offset := 0; offset < 25; offset += 10 {
		code, page, raw := getSuggestions(t, server, fmt.Sprintf("?limit=10&offset=%d", offset))
		if code != http.StatusOK {
			t.Fatalf("status %d: %s", code, raw)
		}
		if page.Total != 25 || page.TotalPages != 3 || page.Limit != 10 || page.Offset != offset {
			t.Errorf("envelope = %+v", page)
		}
		for _, e := range page.Data {
			if seen[e.TMDBID] {
				t.Errorf("title %d returned on two pages", e.TMDBID)
			}
			seen[e.TMDBID] = true
			order = append(order, e.TMDBID)
		}
	}
	if len(seen) != 25 {
		t.Errorf("distinct titles over the pages = %d, want 25", len(seen))
	}
	_, again, _ := getSuggestions(t, server, "?limit=10&offset=0")
	if !sameInts(tmdbIDs(again.Data), order[:10]) {
		t.Errorf("first page changed between identical requests: %v vs %v", tmdbIDs(again.Data), order[:10])
	}
	_, beyond, _ := getSuggestions(t, server, "?limit=10&offset=100")
	if len(beyond.Data) != 0 || beyond.Total != 25 {
		t.Errorf("page past the end = %+v", beyond)
	}
}

func TestSuggestions_MakesNoUpstreamCallAndWritesNothing(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.scoredMovie(1, "Scored", 80, 100, sgDaysAgo(10))
	m := s.movie(2, "Unscored")
	s.line(&m, nil, models.StateProcessed, sgDaysAgo(10))

	var upstream int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&upstream, 1)
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer srv.Close()
	tmdb.SetBaseURL(srv.URL)

	server := NewServer()
	server.tmdbClient = tmdb.NewClient(tmdb.Config{APIKey: "k"})
	server.ratings = ratings.NewService(func() ratings.TMDBSource {
		atomic.AddInt32(&upstream, 1)
		return nil
	})

	var before int64
	s.db.Model(&models.MediaRating{}).Count(&before)

	if code, _, raw := getSuggestions(t, server, "?type=all"); code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if n := atomic.LoadInt32(&upstream); n != 0 {
		t.Errorf("the endpoint reached an upstream source %d time(s)", n)
	}
	var after int64
	s.db.Model(&models.MediaRating{}).Count(&after)
	if before != after {
		t.Errorf("ratings rows changed: %d -> %d", before, after)
	}
}

func TestSuggestions_RankingIsBoundedByTheMaximum(t *testing.T) {
	s := newSuggestionsSeed(t)
	suggestionsMaxResults = func() int { return 10 }
	t.Cleanup(func() { suggestionsMaxResults = configuredSuggestionsMax })
	// 25 scored titles; ratings decrease with the id so the order is known.
	for i := 1; i <= 25; i++ {
		s.scoredMovie(i, fmt.Sprintf("Movie %d", i), 95-i, 200, sgDaysAgo(10))
	}
	server := NewServer()

	_, first, _ := getSuggestions(t, server, "?limit=4&offset=0")
	if first.Total != 10 || first.TotalPages != 3 {
		t.Errorf("envelope = total %d pages %d, want 10 and 3", first.Total, first.TotalPages)
	}
	if got := tmdbIDs(first.Data); !sameInts(got, []int{1, 2, 3, 4}) {
		t.Errorf("first page = %v, want the 4 best titles", got)
	}
	_, last, _ := getSuggestions(t, server, "?limit=4&offset=8")
	if got := tmdbIDs(last.Data); !sameInts(got, []int{9, 10}) {
		t.Errorf("last page = %v, want titles 9 and 10", got)
	}
	_, beyond, _ := getSuggestions(t, server, "?limit=4&offset=10")
	if len(beyond.Data) != 0 || beyond.Total != 10 {
		t.Errorf("page at the cap = %+v, want no entry and total 10", beyond)
	}
	// The cap never changes the coverage.
	if first.Coverage.Eligible != 25 || first.Coverage.Scored != 25 {
		t.Errorf("coverage = %+v, want 25 scored of 25", first.Coverage)
	}
}

func TestSuggestions_FewerTitlesThanTheMaximum(t *testing.T) {
	s := newSuggestionsSeed(t)
	for i := 1; i <= 7; i++ {
		s.scoredMovie(i, fmt.Sprintf("Movie %d", i), 80, 300, sgDaysAgo(10))
	}
	_, body, _ := getSuggestions(t, NewServer(), "")
	if body.Total != 7 {
		t.Errorf("total = %d, want 7 with the default maximum of 100", body.Total)
	}
}

func TestSuggestions_MaximumOverrideAppliesWithoutRestart(t *testing.T) {
	s := newSuggestionsSeed(t)
	for i := 1; i <= 25; i++ {
		s.scoredMovie(i, fmt.Sprintf("Movie %d", i), 95-i, 200, sgDaysAgo(10))
	}
	// A window smaller than the override: the discoveries mode still fills the list.
	suggestionsDiscoveryWindow = func() int { return 5 }
	t.Cleanup(func() { suggestionsDiscoveryWindow = configuredDiscoveryWindow })
	server := NewServer()

	assertTotals := func(step string, want int64) {
		t.Helper()
		for _, mode := range []string{"best", "discoveries"} {
			if _, body, _ := getSuggestions(t, server, "?mode="+mode); body.Total != want {
				t.Errorf("%s, mode %s: total = %d, want %d", step, mode, body.Total, want)
			}
		}
	}

	assertTotals("no override", 25)

	if err := settings.SetOverride("suggestions.max_results", json.RawMessage(`10`)); err != nil {
		t.Fatalf("SetOverride failed: %v", err)
	}
	assertTotals("override of 10", 10)

	if err := settings.ClearOverride("suggestions.max_results"); err != nil {
		t.Fatalf("ClearOverride failed: %v", err)
	}
	assertTotals("override cleared", 25)
}

func TestSuggestionsMaxResults_DefaultsWhenUnset(t *testing.T) {
	if got := configuredSuggestionsMax(); got != 100 {
		t.Errorf("max with no config = %d, want 100", got)
	}
}
