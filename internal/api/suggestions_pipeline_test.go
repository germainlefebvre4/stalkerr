package api

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"sort"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/config"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/ratings"
)

// --- seeding helpers ------------------------------------------------------------

// facetMovie adds a processed movie with genres and a year (genres "" stores
// none) and its stored score.
func (s *sgSeed) facetMovie(tmdbID int, genres string, year, score, votes int, created time.Time) uint {
	s.n++
	m := models.Movie{TMDBID: tmdbID, TMDBTitle: fmt.Sprintf("Movie %d", tmdbID), TMDBYear: year}
	if genres != "" {
		g := genres
		m.TMDBGenres = &g
	}
	if err := s.db.Create(&m).Error; err != nil {
		s.t.Fatal(err)
	}
	line := s.line(&m.ID, nil, models.StateProcessed, created)
	s.rate(models.MediaTypeMovie, tmdbID, score, votes)
	return line
}

// rankedMovie adds a movie whose rank is its TMDB id: every title has the same
// votes and the score decreases with the id (ties are broken by the id), so the
// `best` order is 1, 2, 3, ... for ids up to 400.
func (s *sgSeed) rankedMovie(id int, genres string, year int, created time.Time) {
	s.facetMovie(id, genres, year, 95-(id-1)/10, 1000, created)
}

// seedRanked adds movies 1..n ranked by id, all Drama from 1999.
func (s *sgSeed) seedRanked(n int) {
	for id := 1; id <= n; id++ {
		s.rankedMovie(id, "Drama", 1999, sgDaysAgo(100))
	}
}

// facetSeries adds a processed series (one episode row) with genres and a year.
func (s *sgSeed) facetSeries(tmdbID int, genres string, year, score, votes int, created time.Time) {
	s.n++
	season, ep := 1, 1
	g := genres
	show := models.TVShow{TMDBID: tmdbID, TMDBTitle: fmt.Sprintf("Show %d", tmdbID), TMDBYear: year, TMDBGenres: &g, Season: &season, Episode: &ep}
	if err := s.db.Create(&show).Error; err != nil {
		s.t.Fatal(err)
	}
	s.line(nil, &show.ID, models.StateProcessed, created)
	s.rate(models.MediaTypeTV, tmdbID, score, votes)
}

// allIDs reads every page of a request and returns the TMDB ids in order.
func allIDs(t *testing.T, server *Server, query string, pageSize int) []int {
	t.Helper()
	sep := "?"
	if query != "" {
		sep = query + "&"
	}
	var ids []int
	for off := 0; off < 5000; off += pageSize {
		code, body, raw := getSuggestions(t, server, fmt.Sprintf("%slimit=%d&offset=%d", sep, pageSize, off))
		if code != http.StatusOK {
			t.Fatalf("status %d: %s", code, raw)
		}
		if len(body.Data) == 0 {
			break
		}
		ids = append(ids, tmdbIDs(body.Data)...)
	}
	return ids
}

func errorCode(t *testing.T, raw string) string {
	t.Helper()
	var e ErrorResponse
	if err := json.Unmarshal([]byte(raw), &e); err != nil {
		t.Fatalf("not an error body: %s", raw)
	}
	return e.Error
}

func rangeInts(from, to int) []int {
	out := make([]int, 0, to-from+1)
	for i := from; i <= to; i++ {
		out = append(out, i)
	}
	return out
}

// isSubsequence reports whether sub appears in all, in the same order.
func isSubsequence(sub, all []int) bool {
	i := 0
	for _, v := range all {
		if i < len(sub) && sub[i] == v {
			i++
		}
	}
	return i == len(sub)
}

// --- 3.1 parameters ---------------------------------------------------------------

func TestSuggestions_ModeDefaultsToBest(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(30)
	server := NewServer()

	_, none, _ := getSuggestions(t, server, "?limit=30")
	_, best, _ := getSuggestions(t, server, "?limit=30&mode=best")
	if !sameInts(tmdbIDs(none.Data), tmdbIDs(best.Data)) || !sameInts(tmdbIDs(none.Data), rangeInts(1, 30)) {
		t.Errorf("default = %v, best = %v, want both 1..30", tmdbIDs(none.Data), tmdbIDs(best.Data))
	}
}

func TestSuggestions_InvalidParametersAreRejected(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(5)
	server := NewServer()

	cases := []struct{ query, code string }{
		{"?mode=random", "invalid_mode"},
		{"?mode=Best", "invalid_mode"},
		{"?decade=1993", "invalid_decade"},
		{"?decade=eighties", "invalid_decade"},
		{"?decade=0", "invalid_decade"},
		{"?decade=-1980", "invalid_decade"},
		{"?decade=1980.0", "invalid_decade"},
		{"?decade=1980&decade=1993", "invalid_decade"},
	}
	for _, tc := range cases {
		code, body, raw := getSuggestions(t, server, tc.query)
		if code != http.StatusBadRequest {
			t.Errorf("%s: status %d, want 400: %s", tc.query, code, raw)
			continue
		}
		if got := errorCode(t, raw); got != tc.code {
			t.Errorf("%s: error code %q, want %q", tc.query, got, tc.code)
		}
		if len(body.Data) != 0 {
			t.Errorf("%s: a list was returned", tc.query)
		}
	}
}

func TestSuggestions_ValidModeGenreAndDecade(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Thriller", 1994, sgDaysAgo(10))
	s.rankedMovie(2, "Drama", 1985, sgDaysAgo(10))
	server := NewServer()

	for _, q := range []string{"?mode=discoveries", "?genre=Thriller", "?decade=1990", "?mode=best&genre=thriller&decade=1990&type=movie&recent=false"} {
		if code, _, raw := getSuggestions(t, server, q); code != http.StatusOK {
			t.Errorf("%s: status %d: %s", q, code, raw)
		}
	}
}

func TestSuggestions_EmptyGenreAndDecadeMeanNone(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Thriller", 1994, sgDaysAgo(10))
	s.rankedMovie(2, "", 0, sgDaysAgo(10)) // no genre, no year
	server := NewServer()

	for _, q := range []string{"?genre=", "?decade=", "?genre=&decade=", "?genre=%20%20"} {
		code, body, raw := getSuggestions(t, server, q)
		if code != http.StatusOK || body.Total != 2 {
			t.Errorf("%s: status %d total %d, want 200 and 2 (as without the parameter): %s", q, code, body.Total, raw)
		}
	}
}

// --- 3.2 facets -------------------------------------------------------------------

func TestSuggestions_GenreFilterMatchesWholeNamesWithoutCase(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Science Fiction, Thriller", 2001, sgDaysAgo(10))
	s.rankedMovie(2, "Fiction", 2002, sgDaysAgo(10))
	s.rankedMovie(3, "Drama", 2003, sgDaysAgo(10))
	s.rankedMovie(4, "", 2004, sgDaysAgo(10)) // no genre
	server := NewServer()

	cases := []struct {
		query string
		want  []int
	}{
		{"?genre=Fiction", []int{2}},           // never a part of "Science Fiction"
		{"?genre=science%20fiction", []int{1}}, // case-insensitive
		{"?genre=THRILLER", []int{1}},
		{"?genre=Western", []int{}}, // unknown genre: empty list, not an error
	}
	for _, tc := range cases {
		code, body, raw := getSuggestions(t, server, tc.query)
		if code != http.StatusOK {
			t.Fatalf("%s: status %d: %s", tc.query, code, raw)
		}
		if got := tmdbIDs(body.Data); !sameInts(got, tc.want) || body.Total != int64(len(tc.want)) {
			t.Errorf("%s: ids %v total %d, want %v", tc.query, got, body.Total, tc.want)
		}
	}
	// A title without genre is in no genre list but stays in the unfiltered one.
	_, all, _ := getSuggestions(t, server, "")
	if !slices.Contains(tmdbIDs(all.Data), 4) {
		t.Errorf("a title without genre must stay in the unfiltered list: %v", tmdbIDs(all.Data))
	}
}

func TestSuggestions_DecadeFilter(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Drama", 1979, sgDaysAgo(10))
	s.rankedMovie(2, "Drama", 1980, sgDaysAgo(10))
	s.rankedMovie(3, "Drama", 1989, sgDaysAgo(10))
	s.rankedMovie(4, "Drama", 1990, sgDaysAgo(10))
	s.rankedMovie(5, "Drama", 0, sgDaysAgo(10)) // unknown year
	server := NewServer()

	_, got, _ := getSuggestions(t, server, "?decade=1980")
	if !sameInts(tmdbIDs(got.Data), []int{2, 3}) || got.Total != 2 {
		t.Errorf("decade=1980 = %v (total %d), want [2 3]", tmdbIDs(got.Data), got.Total)
	}
	_, none, _ := getSuggestions(t, server, "?decade=2000")
	if none.Total != 0 || len(none.Data) != 0 {
		t.Errorf("decade=2000 = %+v, want empty", none)
	}
}

func TestSuggestions_GenreAndDecadeTogether(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Drama", 1975, sgDaysAgo(10))
	s.rankedMovie(2, "Comedy", 1975, sgDaysAgo(10))
	s.rankedMovie(3, "Drama", 1995, sgDaysAgo(10))
	s.rankedMovie(4, "Drama, Comedy", 1971, sgDaysAgo(10))
	server := NewServer()

	_, got, _ := getSuggestions(t, server, "?genre=Drama&decade=1970")
	if !sameInts(tmdbIDs(got.Data), []int{1, 4}) {
		t.Errorf("genre=Drama&decade=1970 = %v, want [1 4]", tmdbIDs(got.Data))
	}
}

func TestSuggestions_SeveralGenresAndDecades(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Drama", 1975, sgDaysAgo(10))
	s.rankedMovie(2, "Comedy", 1985, sgDaysAgo(10))
	s.rankedMovie(3, "Western", 1975, sgDaysAgo(10))
	s.rankedMovie(4, "Drama, Comedy", 1995, sgDaysAgo(10))
	server := NewServer()

	cases := []struct {
		query string
		want  []int
	}{
		// Several values of one filter widen it, and a title is listed once.
		{"?genre=Drama&genre=Comedy", []int{1, 2, 4}},
		{"?decade=1970&decade=1990", []int{1, 3, 4}},
		// The two filters narrow each other.
		{"?genre=Drama&genre=Comedy&decade=1970&decade=1980", []int{1, 2}},
		// Empty values are ignored among the others.
		{"?genre=&genre=Western&decade=&decade=1970", []int{3}},
	}
	for _, tc := range cases {
		code, body, raw := getSuggestions(t, server, tc.query)
		if code != http.StatusOK {
			t.Fatalf("%s: status %d: %s", tc.query, code, raw)
		}
		if got := tmdbIDs(body.Data); !sameInts(got, tc.want) || body.Total != int64(len(tc.want)) {
			t.Errorf("%s: ids %v total %d, want %v", tc.query, got, body.Total, tc.want)
		}
	}
}

// The facet is applied before the cap: it is the best N of the facet, not the
// facet's share of the global best N.
func TestSuggestions_FacetOpensTitlesBeyondTheGlobalCap(t *testing.T) {
	s := newSuggestionsSeed(t)
	for id := 1; id <= 400; id++ {
		genre := "Drama"
		if id <= 4 || (id >= 101 && id <= 350) {
			genre = "Western" // 4 in the global best 100, 250 in total
		}
		s.rankedMovie(id, genre, 1999, sgDaysAgo(100))
	}
	server := NewServer()

	_, plain, _ := getSuggestions(t, server, "?limit=100")
	westerns := allIDs(t, server, "?genre=Western", 50)
	if len(westerns) != 100 {
		t.Fatalf("genre=Western lists %d titles, want 100", len(westerns))
	}
	want := append(rangeInts(1, 4), rangeInts(101, 196)...)
	if !sameInts(westerns, want) {
		t.Errorf("westerns = %v, want ranks 1-4 then 101-196", westerns)
	}
	_, w, _ := getSuggestions(t, server, "?genre=Western")
	if w.Total != 100 || w.TotalPages != 5 {
		t.Errorf("total = %d, pages = %d, want 100 and 5", w.Total, w.TotalPages)
	}

	// Same weighted rating with and without the facet, and same coverage.
	suggestionsMaxResults = func() int { return 400 }
	t.Cleanup(func() { suggestionsMaxResults = configuredSuggestionsMax })
	_, wide, _ := getSuggestions(t, server, "?limit=400")
	byID := map[int]float64{}
	for _, e := range wide.Data {
		byID[e.TMDBID] = e.WeightedRating
	}
	_, filtered, _ := getSuggestions(t, server, "?genre=Western&limit=400")
	for _, e := range filtered.Data {
		if e.WeightedRating != byID[e.TMDBID] {
			t.Fatalf("title %d: weighted rating %v with the facet, %v without", e.TMDBID, e.WeightedRating, byID[e.TMDBID])
		}
	}
	if filtered.Coverage != plain.Coverage || plain.Coverage.Scored != 400 {
		t.Errorf("coverage with facet %+v, without %+v, want unchanged 400", filtered.Coverage, plain.Coverage)
	}
}

// --- 3.3 dismissals in the pipeline -------------------------------------------------

func TestSuggestions_DismissedBestTitleIsReplacedByTheNextRanked(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(105) // default maximum is 100
	server := NewServer()

	s.dismissAt(models.MediaTypeMovie, 1, sgDaysAgo(1))
	ids := allIDs(t, server, "", 50)
	if len(ids) != 100 || ids[0] != 2 || ids[99] != 101 {
		t.Errorf("list = %d titles from %d to %d, want 100 titles from 2 to 101 (the 101st refills)", len(ids), ids[0], ids[len(ids)-1])
	}
	if slices.Contains(ids, 1) {
		t.Errorf("the dismissed title is listed")
	}
	_, body, _ := getSuggestions(t, server, "")
	if body.Total != 100 {
		t.Errorf("total = %d, want 100", body.Total)
	}

	// Restoring it puts it back at its rank.
	if err := s.db.Where("tmdb_id = 1").Delete(&models.SuggestionDismissal{}).Error; err != nil {
		t.Fatal(err)
	}
	if ids := allIDs(t, server, "", 50); ids[0] != 1 || ids[99] != 100 {
		t.Errorf("after restoring: %d..%d, want 1..100", ids[0], ids[len(ids)-1])
	}
}

func TestSuggestions_DismissalWithFewerTitlesThanTheMaximum(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(37)
	s.dismissAt(models.MediaTypeMovie, 5, sgDaysAgo(1))

	_, body, _ := getSuggestions(t, NewServer(), "")
	if body.Total != 36 {
		t.Errorf("total = %d, want 36", body.Total)
	}
}

func TestSuggestions_DismissalIsPerMediaType(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(7, "Drama", 2000, sgDaysAgo(10))
	s.facetSeries(7, "Drama", 2000, 80, 1000, sgDaysAgo(10))
	s.dismissAt(models.MediaTypeTV, 7, sgDaysAgo(1))

	_, body, _ := getSuggestions(t, NewServer(), "")
	if body.Total != 1 || body.Data[0].MediaType != models.MediaTypeMovie {
		t.Errorf("list = %+v, want only the movie 7", body.Data)
	}
}

func TestSuggestions_DismissedTitleIsAbsentFromEveryView(t *testing.T) {
	s := newSuggestionsSeed(t)
	for id := 1; id <= 6; id++ {
		s.rankedMovie(id, "Thriller", 1994, sgDaysAgo(2)) // all recent
	}
	s.dismissAt(models.MediaTypeMovie, 1, sgDaysAgo(1))
	server := NewServer()

	for _, q := range []string{
		"", "?recent=true", "?type=movie", "?mode=discoveries", "?mode=discoveries&recent=true",
		"?genre=Thriller", "?decade=1990", "?type=movie&recent=true&genre=Thriller&decade=1990&mode=discoveries",
	} {
		ids := allIDs(t, server, q, 20)
		if slices.Contains(ids, 1) || len(ids) != 5 {
			t.Errorf("%q = %v, want the 5 other titles without 1", q, ids)
		}
	}
	// The best of the others is first: the second ranked title leads.
	if ids := allIDs(t, server, "", 20); ids[0] != 2 {
		t.Errorf("first title = %d, want 2", ids[0])
	}
}

func TestSuggestions_DismissedSeriesStaysOutWhenItBecomesRecent(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.facetSeries(9, "Drama", 2015, 90, 5000, sgDaysAgo(200))
	s.dismissAt(models.MediaTypeTV, 9, sgDaysAgo(100))
	// A new processed episode makes the series recent.
	var show models.TVShow
	if err := s.db.First(&show, "tmdb_id = ?", 9).Error; err != nil {
		t.Fatal(err)
	}
	s.line(nil, &show.ID, models.StateProcessed, sgDaysAgo(1))

	_, recent, _ := getSuggestions(t, NewServer(), "?recent=true")
	if recent.Total != 0 {
		t.Errorf("recent zone = %v, want the dismissed series out", tmdbIDs(recent.Data))
	}
}

func TestSuggestions_DismissalsDoNotChangeRatingsOrCoverage(t *testing.T) {
	s := newSuggestionsSeed(t)
	for id := 1; id <= 12; id++ {
		s.facetMovie(id, "Drama", 1999, 50+id*3, 100*id, sgDaysAgo(10))
	}
	server := NewServer()

	_, before, _ := getSuggestions(t, server, "?limit=100")
	wr := map[int]float64{}
	for _, e := range before.Data {
		wr[e.TMDBID] = e.WeightedRating
	}
	s.dismissAt(models.MediaTypeMovie, 12, sgDaysAgo(1)) // the best
	s.dismissAt(models.MediaTypeMovie, 3, sgDaysAgo(1))
	_, after, _ := getSuggestions(t, server, "?limit=100")

	if after.Total != 10 {
		t.Fatalf("total = %d, want 10", after.Total)
	}
	for _, e := range after.Data {
		if e.WeightedRating != wr[e.TMDBID] {
			t.Errorf("title %d: weighted rating %v after the dismissals, %v before", e.TMDBID, e.WeightedRating, wr[e.TMDBID])
		}
	}
	if after.Coverage != before.Coverage || after.Coverage.Scored != 12 || after.Coverage.Eligible != 12 {
		t.Errorf("coverage %+v after, %+v before, want an unchanged 12 of 12", after.Coverage, before.Coverage)
	}
}

// --- 3.4 discovery window ------------------------------------------------------------

func TestSuggestionsDiscoveryWindow_DefaultAndInvalid(t *testing.T) {
	prev := config.Get()
	t.Cleanup(func() { config.SetConfig(prev) })

	config.SetConfig(nil)
	if got := configuredDiscoveryWindow(); got != 300 {
		t.Errorf("window with no config = %d, want 300", got)
	}
	cases := map[string]struct{ configured, want int }{
		"unset":    {0, 300},
		"negative": {-5, 300},
		"valid":    {450, 450},
		"small":    {1, 1}, // raised to the maximum only by effectiveDiscoveryWindow
	}
	for name, tc := range cases {
		config.SetConfig(&config.Config{Suggestions: config.SuggestionsConfig{DiscoveryWindow: tc.configured}})
		if got := configuredDiscoveryWindow(); got != tc.want {
			t.Errorf("%s: configured window %d gives %d, want %d", name, tc.configured, got, tc.want)
		}
	}
	config.SetConfig(&config.Config{Suggestions: config.SuggestionsConfig{DiscoveryWindow: -1}})
	if got := effectiveDiscoveryWindow(); got != 300 {
		t.Errorf("effective window for an invalid value = %d, want 300", got)
	}
}

func TestSuggestionsDiscoveryWindow_IsRaisedToTheMaximum(t *testing.T) {
	suggestionsDiscoveryWindow = func() int { return 50 }
	suggestionsMaxResults = func() int { return 100 }
	t.Cleanup(func() {
		suggestionsDiscoveryWindow = configuredDiscoveryWindow
		suggestionsMaxResults = configuredSuggestionsMax
	})
	if got := effectiveDiscoveryWindow(); got != 100 {
		t.Errorf("window 50 with maximum 100 = %d, want 100", got)
	}
	suggestionsDiscoveryWindow = func() int { return 100 }
	if got := effectiveDiscoveryWindow(); got != 100 {
		t.Errorf("window equal to the maximum = %d, want 100", got)
	}
	suggestionsDiscoveryWindow = func() int { return 400 }
	if got := effectiveDiscoveryWindow(); got != 400 {
		t.Errorf("window 400 = %d, want 400", got)
	}
}

// --- 3.5 discoveries selection -------------------------------------------------------

// testRotationOrder orders ids by an independent implementation of the spec's
// key: sha256("<week>|movie|<id>") as an unsigned 64-bit integer.
func testRotationOrder(ids []int, week string) []int {
	key := func(id int) uint64 {
		sum := sha256.Sum256([]byte(fmt.Sprintf("%s|movie|%d", week, id)))
		return binary.BigEndian.Uint64(sum[:8])
	}
	out := slices.Clone(ids)
	sort.SliceStable(out, func(i, j int) bool { return key(out[i]) < key(out[j]) })
	return out
}

func TestSuggestions_DiscoveriesPicksTheMaximumAmongTheWindow(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(350)
	server := NewServer()

	ids := allIDs(t, server, "?mode=discoveries", 50)
	if len(ids) != 100 {
		t.Fatalf("%d titles, want 100", len(ids))
	}
	for _, id := range ids {
		if id > 300 {
			t.Errorf("title %d is ranked beyond the window of 300", id)
		}
	}
	// It is the 100 smallest keys of the best 300, in key order.
	want := testRotationOrder(rangeInts(1, 300), "2026-W25")[:100]
	if !sameInts(ids, want) {
		t.Errorf("selection = %v\nwant       %v", ids, want)
	}
	_, body, _ := getSuggestions(t, server, "?mode=discoveries")
	if body.Total != 100 || body.TotalPages != 5 {
		t.Errorf("total = %d, pages = %d, want 100 and 5", body.Total, body.TotalPages)
	}
	if !sameInts(ids, allIDs(t, server, "?mode=discoveries", 7)) {
		t.Errorf("the list depends on the page size")
	}
}

func TestSuggestions_DiscoveriesWithAWindowLargerThanTheRankedSet(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(60)

	ids := allIDs(t, NewServer(), "?mode=discoveries", 25)
	if !sameInts(ids, testRotationOrder(rangeInts(1, 60), "2026-W25")) {
		t.Errorf("list = %v, want the 60 titles in rotation order", ids)
	}
	_, body, _ := getSuggestions(t, NewServer(), "?mode=discoveries")
	if body.Total != 60 {
		t.Errorf("total = %d, want 60", body.Total)
	}
}

func TestSuggestions_DiscoveriesWithAWindowBelowTheMaximum(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(250)
	suggestionsDiscoveryWindow = func() int { return 50 }
	t.Cleanup(func() { suggestionsDiscoveryWindow = configuredDiscoveryWindow })

	ids := allIDs(t, NewServer(), "?mode=discoveries", 50)
	want := testRotationOrder(rangeInts(1, 100), "2026-W25") // raised to 100
	if !sameInts(ids, want) {
		t.Errorf("list = %v, want all of the best 100 in rotation order", ids)
	}
}

func TestSuggestions_DiscoveriesKeepsTheTrueRatings(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(150)
	server := NewServer()

	_, disc, _ := getSuggestions(t, server, "?mode=discoveries&limit=150")
	suggestionsMaxResults = func() int { return 150 }
	t.Cleanup(func() { suggestionsMaxResults = configuredSuggestionsMax })
	_, bestWide, _ := getSuggestions(t, server, "?limit=150")

	byID := map[int]SuggestionEntry{}
	for _, e := range bestWide.Data {
		byID[e.TMDBID] = e
	}
	if len(disc.Data) == 0 {
		t.Fatal("no discoveries")
	}
	for _, e := range disc.Data {
		b := byID[e.TMDBID]
		if e.Score != b.Score || e.Votes != b.Votes || e.WeightedRating != b.WeightedRating {
			t.Errorf("title %d: %+v in discoveries, %+v in best", e.TMDBID, e, b)
		}
	}
	if disc.Coverage != bestWide.Coverage {
		t.Errorf("coverage differs between modes: %+v / %+v", disc.Coverage, bestWide.Coverage)
	}
}

func TestSuggestions_DiscoveriesWindowExcludesLibraryAndDismissedTitles(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(120)
	suggestionsDiscoveryWindow = func() int { return 10 }
	suggestionsMaxResults = func() int { return 5 }
	t.Cleanup(func() {
		suggestionsDiscoveryWindow = configuredDiscoveryWindow
		suggestionsMaxResults = configuredSuggestionsMax
	})
	// The window of 10 is formed after the exclusions: 1, 2 and 3 are out, so it
	// holds 4 to 13.
	s.dismissAt(models.MediaTypeMovie, 1, sgDaysAgo(1))
	s.dismissAt(models.MediaTypeMovie, 2, sgDaysAgo(1))
	radarr := newArrFake(t, []map[string]any{{"id": 1, "tmdbId": 3, "monitored": true, "hasFile": false}})
	server, _ := libraryTestServer(t, radarr.srv.URL, "")
	suggestionsNow = func() time.Time { return suggestionsTestNow }

	ids := allIDs(t, server, "?mode=discoveries", 5)
	want := testRotationOrder(rangeInts(4, 13), "2026-W25")[:5]
	if !sameInts(ids, want) {
		t.Errorf("list = %v, want %v (window 4..13)", ids, want)
	}
}

func TestRotationWeek_IsTheISOWeekInUTC(t *testing.T) {
	cases := map[time.Time]string{
		time.Date(2026, 6, 15, 0, 0, 0, 0, time.UTC):                      "2026-W25", // Monday
		time.Date(2026, 6, 21, 23, 59, 0, 0, time.UTC):                    "2026-W25", // Sunday
		time.Date(2026, 6, 22, 0, 0, 0, 0, time.UTC):                      "2026-W26",
		time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC):                      "2026-W53", // the ISO year differs from the calendar year
		time.Date(2024, 12, 30, 12, 0, 0, 0, time.UTC):                    "2025-W01",
		time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC):                       "2026-W01",
		time.Date(2026, 6, 14, 23, 0, 0, 0, time.FixedZone("x", -2*3600)): "2026-W25", // Sunday 23:00 at -2h is Monday 01:00 UTC
	}
	for at, want := range cases {
		if got := rotationWeek(at); got != want {
			t.Errorf("rotationWeek(%v) = %s, want %s", at, got, want)
		}
	}
}

func TestRotationKey_IsAStableFunctionOfWeekTypeAndID(t *testing.T) {
	sum := sha256.Sum256([]byte("2026-W25|movie|603"))
	want := binary.BigEndian.Uint64(sum[:8])
	if got := rotationKey("2026-W25", "movie", 603); got != want {
		t.Errorf("rotationKey = %d, want %d", got, want)
	}
	if rotationKey("2026-W25", "movie", 603) == rotationKey("2026-W25", "tv", 603) {
		t.Errorf("the media type must be part of the key")
	}
	if rotationKey("2026-W25", "movie", 603) == rotationKey("2026-W26", "movie", 603) {
		t.Errorf("the week must be part of the key")
	}
}

// --- 3.6 rotation properties ---------------------------------------------------------

func TestSuggestions_DiscoveriesIsStableWithinAWeek(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(350)
	server := NewServer()

	first := allIDs(t, server, "?mode=discoveries", 100)
	for _, at := range []time.Time{
		time.Date(2026, 6, 15, 0, 0, 0, 0, time.UTC),
		time.Date(2026, 6, 18, 9, 30, 0, 0, time.UTC),
		time.Date(2026, 6, 21, 23, 59, 59, 0, time.UTC),
	} {
		suggestionsNow = func() time.Time { return at }
		if got := allIDs(t, server, "?mode=discoveries", 100); !sameInts(got, first) {
			t.Errorf("list at %v differs inside the same week", at)
		}
	}
}

func TestSuggestions_DiscoveriesPagesNeverRepeatOrSkip(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(350)
	server := NewServer()

	whole := allIDs(t, server, "?mode=discoveries", 100)
	for _, size := range []int{7, 20, 33} {
		paged := allIDs(t, server, "?mode=discoveries", size)
		if !sameInts(paged, whole) {
			t.Errorf("pages of %d do not add up to the whole list", size)
		}
	}
	seen := map[int]bool{}
	for _, id := range whole {
		if seen[id] {
			t.Errorf("title %d appears twice", id)
		}
		seen[id] = true
	}
}

func TestSuggestions_DiscoveriesChangesWithTheWeek(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(350)
	server := NewServer()

	thisWeek := allIDs(t, server, "?mode=discoveries", 100)
	suggestionsNow = func() time.Time { return suggestionsTestNow.Add(7 * 24 * time.Hour) }
	nextWeek := allIDs(t, server, "?mode=discoveries", 100)

	if sameInts(thisWeek, nextWeek) {
		t.Errorf("the selection did not change from one week to the next")
	}
	if !sameInts(nextWeek, testRotationOrder(rangeInts(1, 300), "2026-W26")[:100]) {
		t.Errorf("next week's list is not derived from its own week")
	}
}

func TestSuggestions_DismissingDoesNotReshuffleDiscoveries(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(350)
	server := NewServer()

	before := allIDs(t, server, "?mode=discoveries", 100)
	dismissed := before[10]
	s.dismissAt(models.MediaTypeMovie, dismissed, sgDaysAgo(1))
	after := allIDs(t, server, "?mode=discoveries", 100)

	if len(after) != 100 || slices.Contains(after, dismissed) {
		t.Fatalf("after: %d titles, dismissed one listed = %v", len(after), slices.Contains(after, dismissed))
	}
	var kept, entering []int
	for _, id := range after {
		if slices.Contains(before, id) {
			kept = append(kept, id)
		} else {
			entering = append(entering, id)
		}
	}
	if len(entering) != 1 || len(kept) != 99 {
		t.Fatalf("%d titles kept, %d entering, want 99 and 1", len(kept), len(entering))
	}
	var beforeWithout []int
	for _, id := range before {
		if id != dismissed {
			beforeWithout = append(beforeWithout, id)
		}
	}
	// The titles already listed keep their relative order in the new list.
	if !isSubsequence(beforeWithout, after) {
		t.Errorf("the other titles were reordered or dropped")
	}
}

func TestSuggestions_DiscoveriesWithRecentSelectsAmongRecentTitlesOnly(t *testing.T) {
	s := newSuggestionsSeed(t)
	for id := 1; id <= 60; id++ {
		created := sgDaysAgo(100)
		if id%3 == 0 {
			created = sgDaysAgo(2) // 20 recent titles
		}
		s.rankedMovie(id, "Drama", 1999, created)
	}
	server := NewServer()

	ids := allIDs(t, server, "?mode=discoveries&recent=true", 10)
	var recent []int
	for id := 3; id <= 60; id += 3 {
		recent = append(recent, id)
	}
	if !sameInts(ids, testRotationOrder(recent, "2026-W25")) {
		t.Errorf("list = %v, want the 20 recent titles in rotation order", ids)
	}
}

func TestSuggestions_DiscoveriesRestrictedToAType(t *testing.T) {
	s := newSuggestionsSeed(t)
	for id := 1; id <= 20; id++ {
		s.rankedMovie(id, "Drama", 1999, sgDaysAgo(100))
		s.facetSeries(1000+id, "Drama", 2010, 80, 1000, sgDaysAgo(100))
	}
	suggestionsDiscoveryWindow = func() int { return 15 }
	suggestionsMaxResults = func() int { return 10 }
	t.Cleanup(func() {
		suggestionsDiscoveryWindow = configuredDiscoveryWindow
		suggestionsMaxResults = configuredSuggestionsMax
	})

	_, body, _ := getSuggestions(t, NewServer(), "?mode=discoveries&type=movie&limit=100")
	if body.Total != 10 {
		t.Fatalf("total = %d, want 10", body.Total)
	}
	for _, e := range body.Data {
		if e.MediaType != models.MediaTypeMovie || e.TMDBID > 15 {
			t.Errorf("entry %s %d: want a movie among the best 15 movies", e.MediaType, e.TMDBID)
		}
	}
}

// --- 3.7 facet values ----------------------------------------------------------------

func genreCounts(f SuggestionsFacets) map[string]int {
	out := map[string]int{}
	for _, g := range f.Genres {
		out[g.Name] = g.Count
	}
	return out
}

func decadeCounts(f SuggestionsFacets) map[int]int {
	out := map[int]int{}
	for _, d := range f.Decades {
		out[d.Decade] = d.Count
	}
	return out
}

func TestSuggestions_FacetValuesCountTitlesPerGenreAndDecade(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Drama, Thriller", 1994, sgDaysAgo(10))
	s.rankedMovie(2, "drama", 1999, sgDaysAgo(10)) // same genre, other case
	s.rankedMovie(3, "Science Fiction, Drama, Drama", 1985, sgDaysAgo(10))
	s.rankedMovie(4, "", 0, sgDaysAgo(10)) // adds to no value
	server := NewServer()

	_, body, raw := getSuggestions(t, server, "")
	wantGenres := map[string]int{"Drama": 3, "Thriller": 1, "Science Fiction": 1}
	if got := genreCounts(body.Facets); fmt.Sprint(got) != fmt.Sprint(wantGenres) {
		t.Errorf("genres = %v, want %v (one count per title, case-insensitive, first spelling)", got, wantGenres)
	}
	if got := decadeCounts(body.Facets); fmt.Sprint(got) != fmt.Sprint(map[int]int{1990: 2, 1980: 1}) {
		t.Errorf("decades = %v, want 1990:2 1980:1", got)
	}
	// Sorted: genres by name, decades from the most recent.
	if names := []string{body.Facets.Genres[0].Name, body.Facets.Genres[1].Name, body.Facets.Genres[2].Name}; !slices.Equal(names, []string{"Drama", "Science Fiction", "Thriller"}) {
		t.Errorf("genre order = %v", names)
	}
	if body.Facets.Decades[0].Decade != 1990 || body.Facets.Decades[1].Decade != 1980 {
		t.Errorf("decade order = %+v", body.Facets.Decades)
	}
	if !jsonHasKey(t, raw, "facets") {
		t.Errorf("the response has no facets field: %s", raw)
	}
}

func jsonHasKey(t *testing.T, raw, key string) bool {
	t.Helper()
	var generic map[string]json.RawMessage
	if err := json.Unmarshal([]byte(raw), &generic); err != nil {
		t.Fatal(err)
	}
	_, ok := generic[key]
	return ok
}

func TestSuggestions_FacetValuesAreThoseOfTheRequestedType(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Action, Adventure", 1999, sgDaysAgo(10))
	s.facetSeries(500, "Action & Adventure, Drama", 2012, 80, 1000, sgDaysAgo(10))
	server := NewServer()

	_, tv, _ := getSuggestions(t, server, "?type=tv")
	if got := genreCounts(tv.Facets); fmt.Sprint(got) != fmt.Sprint(map[string]int{"Action": 1, "Adventure": 1, "Drama": 1}) {
		t.Errorf("tv genres = %v", got)
	}
	if got := decadeCounts(tv.Facets); fmt.Sprint(got) != fmt.Sprint(map[int]int{2010: 1}) {
		t.Errorf("tv decades = %v", got)
	}
	_, movies, _ := getSuggestions(t, server, "?type=movie")
	if got := genreCounts(movies.Facets); fmt.Sprint(got) != fmt.Sprint(map[string]int{"Action": 1, "Adventure": 1}) {
		t.Errorf("movie genres = %v", got)
	}
	_, all, _ := getSuggestions(t, server, "?type=all")
	if len(all.Facets.Genres) != 3 {
		t.Errorf("all genres = %v, want the union of both types", all.Facets.Genres)
	}
}

func TestSuggestions_SelectingAFacetDoesNotHideTheOthers(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Thriller", 1994, sgDaysAgo(2))
	s.rankedMovie(2, "Drama", 1985, sgDaysAgo(100))
	s.rankedMovie(3, "Comedy", 2005, sgDaysAgo(100))
	server := NewServer()

	_, base, _ := getSuggestions(t, server, "")
	for _, q := range []string{"?recent=true", "?mode=discoveries"} {
		_, body, _ := getSuggestions(t, server, q)
		if fmt.Sprint(body.Facets) != fmt.Sprint(base.Facets) {
			t.Errorf("%s: facets %+v, want the unfiltered %+v", q, body.Facets, base.Facets)
		}
	}
	for _, q := range []string{"?genre=Thriller", "?decade=1980", "?genre=Thriller&decade=1980"} {
		_, body, _ := getSuggestions(t, server, q)
		if len(body.Facets.Genres) != 3 || len(body.Facets.Decades) != 3 {
			t.Errorf("%s: facets %+v, want every genre and decade still listed", q, body.Facets)
		}
	}
}

func TestSuggestions_FacetCountsFollowTheOtherFacet(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.rankedMovie(1, "Drama", 1985, sgDaysAgo(10))
	s.rankedMovie(2, "Drama", 1994, sgDaysAgo(10))
	s.rankedMovie(3, "Western", 1995, sgDaysAgo(10))
	s.rankedMovie(4, "Comedy", 2005, sgDaysAgo(10))
	server := NewServer()

	cases := []struct {
		query   string
		genres  map[string]int
		decades map[int]int
	}{
		{"?decade=1990", map[string]int{"Comedy": 0, "Drama": 1, "Western": 1}, map[int]int{2000: 1, 1990: 2, 1980: 1}},
		{"?genre=Drama", map[string]int{"Comedy": 1, "Drama": 2, "Western": 1}, map[int]int{2000: 0, 1990: 1, 1980: 1}},
		{"?genre=Drama&genre=Western&decade=1990&decade=2000", map[string]int{"Comedy": 1, "Drama": 1, "Western": 1}, map[int]int{2000: 0, 1990: 2, 1980: 1}},
	}
	for _, tc := range cases {
		_, body, _ := getSuggestions(t, server, tc.query)
		if got := genreCounts(body.Facets); fmt.Sprint(got) != fmt.Sprint(tc.genres) {
			t.Errorf("%s: genres = %v, want %v", tc.query, got, tc.genres)
		}
		if got := decadeCounts(body.Facets); fmt.Sprint(got) != fmt.Sprint(tc.decades) {
			t.Errorf("%s: decades = %v, want %v", tc.query, got, tc.decades)
		}
	}
}

func TestSuggestions_SeriesGenresCountAsMovieGenres(t *testing.T) {
	cases := []struct {
		language string
		movie    string
		series   string
		want     []string
	}{
		{"en-US", "Action, Adventure", "Action & Adventure", []string{"Action", "Adventure"}},
		{"en-US", "Science Fiction, Fantasy", "Sci-Fi & Fantasy", []string{"Fantasy", "Science Fiction"}},
		{"en-US", "War", "War & Politics", []string{"War"}},
		{"fr-FR,fr;q=0.9", "Action, Aventure", "Action & Aventure", []string{"Action", "Aventure"}},
		{"fr-FR", "Science-Fiction, Fantastique", "Sci-Fi & Fantastique", []string{"Fantastique", "Science-Fiction"}},
		{"fr-FR", "Science-Fiction, Fantastique", "Science-Fiction & Fantastique", []string{"Fantastique", "Science-Fiction"}},
		{"fr-FR", "Guerre", "War & Politics", []string{"Guerre"}},
	}
	for _, tc := range cases {
		t.Run(tc.language+" "+tc.series, func(t *testing.T) {
			previous := suggestionsMetadataLanguage
			suggestionsMetadataLanguage = func() string { return tc.language }
			t.Cleanup(func() { suggestionsMetadataLanguage = previous })

			s := newSuggestionsSeed(t)
			s.rankedMovie(1, tc.movie, 1999, sgDaysAgo(10))
			s.facetSeries(500, tc.series, 2012, 80, 1000, sgDaysAgo(10))
			server := NewServer()

			_, body, _ := getSuggestions(t, server, "")
			want := map[string]int{}
			for _, genre := range tc.want {
				want[genre] = 2
			}
			if got := genreCounts(body.Facets); fmt.Sprint(got) != fmt.Sprint(want) {
				t.Errorf("genres = %v, want %v", got, want)
			}
			// The stored series name keeps working for a client that sends it.
			for genre, total := range map[string]int64{tc.want[0]: 2, tc.series: 1} {
				_, filtered, _ := getSuggestions(t, server, "?genre="+url.QueryEscape(genre))
				if filtered.Total != total {
					t.Errorf("genre=%s: total = %d, want %d", genre, filtered.Total, total)
				}
			}
		})
	}
}

func TestSuggestions_FacetValuesIgnoreTheCapAndExcludeDismissedTitles(t *testing.T) {
	s := newSuggestionsSeed(t)
	for id := 1; id <= 150; id++ {
		genre := "Drama"
		if id == 140 {
			genre = "Western" // ranked beyond the cap of 100
		}
		s.rankedMovie(id, genre, 1999, sgDaysAgo(100))
	}
	server := NewServer()

	_, body, _ := getSuggestions(t, server, "")
	if got := genreCounts(body.Facets); got["Western"] != 1 || got["Drama"] != 149 {
		t.Errorf("genres = %v, want the counts taken before the cap", got)
	}

	// The only Western is dismissed: it leaves the facet values.
	s.dismissAt(models.MediaTypeMovie, 140, sgDaysAgo(1))
	_, after, _ := getSuggestions(t, server, "")
	if _, ok := genreCounts(after.Facets)["Western"]; ok {
		t.Errorf("Western is still offered: %+v", after.Facets.Genres)
	}
	if got := genreCounts(after.Facets); got["Drama"] != 149 {
		t.Errorf("Drama = %d, want 149", got["Drama"])
	}
}

func TestSuggestions_FacetValuesAreEmptyListsWhenNothingIsRanked(t *testing.T) {
	s := newSuggestionsSeed(t)
	m := s.movie(1, "Unscored")
	s.line(&m, nil, models.StateProcessed, sgDaysAgo(10))

	_, body, raw := getSuggestions(t, NewServer(), "")
	if len(body.Facets.Genres) != 0 || len(body.Facets.Decades) != 0 {
		t.Errorf("facets = %+v, want empty", body.Facets)
	}
	var generic struct {
		Facets map[string]json.RawMessage `json:"facets"`
	}
	if err := json.Unmarshal([]byte(raw), &generic); err != nil {
		t.Fatal(err)
	}
	if string(generic.Facets["genres"]) != "[]" || string(generic.Facets["decades"]) != "[]" {
		t.Errorf("facets = %s, want [] and []", raw)
	}
}

// --- 3.8 read-only, and no change for a default request -------------------------------

func TestSuggestions_EveryModeAndFacetWritesNothingAndCallsNoUpstream(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.seedRanked(30)
	m := s.movie(500, "Unscored")
	s.line(&m, nil, models.StateProcessed, sgDaysAgo(10))
	s.dismissAt(models.MediaTypeMovie, 2, sgDaysAgo(1))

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

	snapshot := func() string {
		var rates []models.MediaRating
		var dismissals []models.SuggestionDismissal
		var lines []models.ProcessedLine
		s.db.Order("id").Find(&rates)
		s.db.Order("id").Find(&dismissals)
		s.db.Order("id").Find(&lines)
		out, err := json.Marshal([]any{rates, dismissals, lines})
		if err != nil {
			t.Fatal(err)
		}
		return string(out)
	}
	before := snapshot()

	for _, q := range []string{
		"", "?mode=best", "?mode=discoveries", "?recent=true", "?mode=discoveries&recent=true",
		"?genre=Drama", "?decade=1990", "?genre=Drama&decade=1990&mode=discoveries&type=movie",
		"?type=tv&mode=discoveries",
	} {
		if code, _, raw := getSuggestions(t, server, q); code != http.StatusOK {
			t.Fatalf("%q: status %d: %s", q, code, raw)
		}
	}

	if n := atomic.LoadInt32(&upstream); n != 0 {
		t.Errorf("the endpoint reached an upstream source %d time(s)", n)
	}
	if after := snapshot(); after != before {
		t.Errorf("a suggestions request changed ratings, dismissals or playlist lines")
	}
}

func TestSuggestions_DefaultRequestIsTheRankingOrder(t *testing.T) {
	s := newSuggestionsSeed(t)
	for id := 1; id <= 40; id++ {
		s.facetMovie(id, "Drama", 1990+id%10, 40+(id*37)%55, 50+(id*113)%900, sgDaysAgo(10))
	}
	cands, err := ratings.EligibleTitles(s.db, suggestionsTestNow)
	if err != nil {
		t.Fatal(err)
	}
	ranked, _ := rankSuggestions(cands)
	want := make([]int, 0, len(ranked))
	for _, r := range ranked {
		want = append(want, r.cand.TMDBID)
	}

	got := allIDs(t, NewServer(), "", 20)
	if !sameInts(got, want) {
		t.Errorf("default list = %v, want the strict ranking %v", got, want)
	}
}
