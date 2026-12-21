package api

import (
	"fmt"
	"math/rand"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/models"
	"gorm.io/gorm"
)

// seedLargeCatalogue fills the test database with about 16,000 scored eligible
// titles (12,000 movies, 4,000 series of one episode row each), with genres and
// years, to measure the suggestions endpoint at the size of a real catalogue.
func seedLargeCatalogue(b *testing.B, db *gorm.DB) {
	b.Helper()
	rng := rand.New(rand.NewSource(1))
	genres := []string{"Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Family",
		"Fantasy", "History", "Horror", "Music", "Mystery", "Romance", "Science Fiction", "Thriller", "War", "Western"}
	pick := func() string {
		a, c := genres[rng.Intn(len(genres))], genres[rng.Intn(len(genres))]
		if a == c {
			return a
		}
		return a + ", " + c
	}
	created := suggestionsTestNow.Add(-90 * 24 * time.Hour)

	const movies, shows = 12000, 4000
	movieRows := make([]models.Movie, movies)
	for i := range movieRows {
		g := pick()
		movieRows[i] = models.Movie{TMDBID: i + 1, TMDBTitle: fmt.Sprintf("Movie %d", i+1), TMDBYear: 1950 + rng.Intn(76), TMDBGenres: &g}
	}
	showRows := make([]models.TVShow, shows)
	for i := range showRows {
		g, season, ep := pick(), 1, 1
		showRows[i] = models.TVShow{TMDBID: 100000 + i, TMDBTitle: fmt.Sprintf("Show %d", i), TMDBYear: 1980 + rng.Intn(46), TMDBGenres: &g, Season: &season, Episode: &ep}
	}
	if err := db.CreateInBatches(movieRows, 500).Error; err != nil {
		b.Fatal(err)
	}
	if err := db.CreateInBatches(showRows, 500).Error; err != nil {
		b.Fatal(err)
	}

	lines := make([]models.ProcessedLine, 0, movies+shows)
	newLine := func(n int) models.ProcessedLine {
		return models.ProcessedLine{
			LineContent: "x", SourceName: "default", LineHash: fmt.Sprintf("bench%d", n), TvgName: "n", GroupTitle: "g",
			ProcessedAt: suggestionsTestNow, ContentType: models.ContentTypeMovies, State: models.StateProcessed,
			CreatedAt: created, UpdatedAt: suggestionsTestNow,
		}
	}
	for i := range movieRows {
		l := newLine(len(lines))
		id := movieRows[i].ID
		l.MovieID = &id
		lines = append(lines, l)
	}
	for i := range showRows {
		l := newLine(len(lines))
		id := showRows[i].ID
		l.TVShowID = &id
		lines = append(lines, l)
	}
	if err := db.CreateInBatches(lines, 500).Error; err != nil {
		b.Fatal(err)
	}

	fetched := suggestionsTestNow.Add(-time.Hour)
	rates := make([]models.MediaRating, 0, movies+shows)
	rate := func(mediaType string, id int) {
		score, votes := 30+rng.Intn(65), 5+rng.Intn(20000)
		rates = append(rates, models.MediaRating{MediaType: mediaType, TMDBID: id, TMDBScore: &score, TMDBVotes: &votes, TMDBFetchedAt: &fetched})
	}
	for i := range movieRows {
		rate(models.MediaTypeMovie, movieRows[i].TMDBID)
	}
	for i := range showRows {
		rate(models.MediaTypeTV, showRows[i].TMDBID)
	}
	if err := db.CreateInBatches(rates, 500).Error; err != nil {
		b.Fatal(err)
	}
}

// BenchmarkSuggestions measures GET /api/v1/suggestions on a catalogue of about
// 16,000 titles: the default request, then (on code that has them) the
// discoveries mode and a genre facet.
//
//	go test ./internal/api -run '^$' -bench BenchmarkSuggestions -benchtime 20x
func BenchmarkSuggestions(b *testing.B) {
	suggestionsNow = func() time.Time { return suggestionsTestNow }
	b.Cleanup(func() { suggestionsNow = time.Now })
	db := setupTestDB(b)
	seedLargeCatalogue(b, db)
	server := NewServer()

	for _, q := range []struct{ name, query string }{
		{"default", ""},
		{"mode_discoveries", "?mode=discoveries"},
		{"genre_facet", "?genre=Western"},
		{"genre_and_decade", "?genre=Drama&decade=1990"},
	} {
		b.Run(q.name, func(b *testing.B) {
			b.ReportAllocs()
			for i := 0; i < b.N; i++ {
				req, err := http.NewRequest("GET", "/api/v1/suggestions"+q.query, http.NoBody)
				if err != nil {
					b.Fatal(err)
				}
				w := httptest.NewRecorder()
				server.router.ServeHTTP(w, req)
				if w.Code != http.StatusOK {
					b.Fatalf("status %d: %s", w.Code, w.Body.String())
				}
			}
		})
	}
}
