package api

import (
	"fmt"
	"net/http"
	"sort"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/models"
)

// scoredSeries adds a processed episode line for a series and its stored score.
func (s *sgSeed) scoredSeries(tmdbID int, tvdbID *int, title string, score int, created time.Time) {
	s.n++
	season, ep := 1, 1
	show := models.TVShow{TMDBID: tmdbID, TVDBID: tvdbID, TMDBTitle: title, TMDBYear: 2015, Season: &season, Episode: &ep}
	if err := s.db.Create(&show).Error; err != nil {
		s.t.Fatal(err)
	}
	s.line(nil, &show.ID, models.StateProcessed, created)
	s.rate(models.MediaTypeTV, tmdbID, score, 900)
}

func sortedInts(in []int) []int {
	out := append([]int(nil), in...)
	sort.Ints(out)
	return out
}

func TestSuggestions_LibraryExclusion(t *testing.T) {
	s := newSuggestionsSeed(t)
	// Movies: 603 is in Radarr (monitored, no file), 604 is in Radarr
	// (unmonitored, with a file), 700 is unknown to Radarr.
	s.scoredMovie(603, "In Radarr missing", 90, 5000, sgDaysAgo(2))
	s.scoredMovie(604, "In Radarr downloaded", 88, 5000, sgDaysAgo(2))
	s.scoredMovie(700, "Free movie", 80, 5000, sgDaysAgo(2))
	// Series: 5001 is matched through its TVDB id, 5002 through its TMDB id
	// alone, 5003 has no id Sonarr knows (a Sonarr series carries its title and
	// year but those are never compared), 5004 is unknown to Sonarr.
	s.scoredSeries(5001, intPtr(111), "By TVDB", 85, sgDaysAgo(2))
	s.scoredSeries(5002, nil, "By TMDB", 84, sgDaysAgo(2))
	s.scoredSeries(5003, nil, "Same Title Different Id", 83, sgDaysAgo(2))
	s.scoredSeries(5004, intPtr(999), "Free series", 82, sgDaysAgo(2))

	radarrFake := newArrFake(t, []map[string]any{
		{"id": 1, "tmdbId": 603, "monitored": true, "hasFile": false},
		{"id": 2, "tmdbId": 604, "monitored": false, "hasFile": true},
	})
	sonarrFake := newArrFake(t, []map[string]any{
		{"id": 1, "title": "By TVDB", "tvdbId": 111},
		{"id": 2, "title": "By TMDB", "tvdbId": 0, "tmdbId": 5002},
		{"id": 3, "title": "Same Title Different Id", "year": 2015, "tvdbId": 424242, "tmdbId": 777777},
	})
	server, _ := libraryTestServer(t, radarrFake.srv.URL, sonarrFake.srv.URL)

	t.Run("list", func(t *testing.T) {
		code, body, raw := getSuggestions(t, server, "")
		if code != http.StatusOK {
			t.Fatalf("status %d: %s", code, raw)
		}
		if got, want := sortedInts(tmdbIDs(body.Data)), []int{700, 5003, 5004}; !sameInts(got, want) {
			t.Errorf("suggested ids = %v, want %v", got, want)
		}
		if body.Library.Radarr != arrLibApplied || body.Library.Sonarr != arrLibApplied {
			t.Errorf("library = %+v, want both applied", body.Library)
		}
		// The coverage still counts every eligible title, held or not.
		if body.Coverage.Eligible != 7 || body.Coverage.Scored != 7 {
			t.Errorf("coverage = %+v, want 7 scored of 7", body.Coverage)
		}
	})

	t.Run("zone is filtered the same way", func(t *testing.T) {
		_, body, _ := getSuggestions(t, server, "?recent=true")
		if got, want := sortedInts(tmdbIDs(body.Data)), []int{700, 5003, 5004}; !sameInts(got, want) {
			t.Errorf("recent ids = %v, want %v", got, want)
		}
	})

	t.Run("type filter keeps the exclusion", func(t *testing.T) {
		_, body, _ := getSuggestions(t, server, "?type=movie")
		if got := tmdbIDs(body.Data); !sameInts(got, []int{700}) {
			t.Errorf("movie ids = %v, want [700]", got)
		}
	})
}

func TestSuggestions_WeightedRatingsDoNotDependOnTheLibraries(t *testing.T) {
	s := newSuggestionsSeed(t)
	for i := 1; i <= 6; i++ {
		s.scoredMovie(i, fmt.Sprintf("Movie %d", i), 60+i*5, 100*i, sgDaysAgo(20))
	}
	radarrFake := newArrFake(t, []map[string]any{{"id": 1, "tmdbId": 6}})
	server, clock := libraryTestServer(t, radarrFake.srv.URL, "")

	_, with, _ := getSuggestions(t, server, "")
	if with.Library.Radarr != arrLibApplied {
		t.Fatalf("library = %+v", with.Library)
	}

	*clock = clock.Add(arrLibSnapshotTTL + time.Minute)
	radarrFake.fail.Store(true)
	_, without, _ := getSuggestions(t, server, "")
	if without.Library.Radarr != arrLibUnavailable {
		t.Fatalf("library = %+v, want radarr unavailable", without.Library)
	}

	weights := map[int]float64{}
	for _, e := range without.Data {
		weights[e.TMDBID] = e.WeightedRating
	}
	if len(without.Data) != len(with.Data)+1 {
		t.Fatalf("unfiltered list = %d titles, filtered = %d, want one more", len(without.Data), len(with.Data))
	}
	for _, e := range with.Data {
		if w, ok := weights[e.TMDBID]; !ok || w != e.WeightedRating {
			t.Errorf("title %d weighted rating %v with the library, %v without", e.TMDBID, e.WeightedRating, w)
		}
	}
}

func TestSuggestions_ExclusionIsAppliedBeforeTheMaximum(t *testing.T) {
	s := newSuggestionsSeed(t)
	suggestionsMaxResults = func() int { return 3 }
	t.Cleanup(func() { suggestionsMaxResults = configuredSuggestionsMax })
	// Ratings decrease with the id: 1 is the best title.
	for i := 1; i <= 8; i++ {
		s.scoredMovie(i, fmt.Sprintf("Movie %d", i), 100-i*3, 300, sgDaysAgo(20))
	}
	// The two best are already in Radarr.
	radarrFake := newArrFake(t, []map[string]any{{"id": 1, "tmdbId": 1}, {"id": 2, "tmdbId": 2}})
	server, _ := libraryTestServer(t, radarrFake.srv.URL, "")

	_, body, _ := getSuggestions(t, server, "")
	if got := tmdbIDs(body.Data); !sameInts(got, []int{3, 4, 5}) {
		t.Errorf("ids = %v, want the next ranked titles [3 4 5] to fill the list", got)
	}
	if body.Total != 3 || body.TotalPages != 1 {
		t.Errorf("envelope = total %d pages %d, want 3 and 1", body.Total, body.TotalPages)
	}
	if body.Coverage.Eligible != 8 {
		t.Errorf("coverage eligible = %d, want 8 (unchanged by the exclusion and the cap)", body.Coverage.Eligible)
	}
}

func TestSuggestions_LibraryStatusInTheResponse(t *testing.T) {
	s := newSuggestionsSeed(t)
	s.scoredMovie(1, "Movie", 80, 300, sgDaysAgo(20))

	t.Run("nothing configured", func(t *testing.T) {
		server, _ := libraryTestServer(t, "", "")
		code, body, raw := getSuggestions(t, server, "")
		if code != http.StatusOK {
			t.Fatalf("status %d: %s", code, raw)
		}
		if body.Library.Radarr != arrLibNotConfigured || body.Library.Sonarr != arrLibNotConfigured {
			t.Errorf("library = %+v, want both not_configured", body.Library)
		}
		if body.Total != 1 {
			t.Errorf("total = %d, want the title listed", body.Total)
		}
	})

	t.Run("radarr down and sonarr unconfigured still answers 200", func(t *testing.T) {
		radarrFake := newArrFake(t, []map[string]any{{"id": 1, "tmdbId": 1}})
		radarrFake.fail.Store(true)
		server, _ := libraryTestServer(t, radarrFake.srv.URL, "")
		code, body, raw := getSuggestions(t, server, "")
		if code != http.StatusOK {
			t.Fatalf("status %d: %s", code, raw)
		}
		if body.Library.Radarr != arrLibUnavailable || body.Library.Sonarr != arrLibNotConfigured {
			t.Errorf("library = %+v, want radarr unavailable and sonarr not_configured", body.Library)
		}
		if got := tmdbIDs(body.Data); !sameInts(got, []int{1}) {
			t.Errorf("ids = %v, want the movie listed despite being in Radarr, since Radarr could not be read", got)
		}
	})

	t.Run("mixed", func(t *testing.T) {
		radarrFake := newArrFake(t, []map[string]any{})
		sonarrFake := newArrFake(t, []map[string]any{})
		sonarrFake.fail.Store(true)
		server, _ := libraryTestServer(t, radarrFake.srv.URL, sonarrFake.srv.URL)
		_, body, _ := getSuggestions(t, server, "")
		if body.Library.Radarr != arrLibApplied || body.Library.Sonarr != arrLibUnavailable {
			t.Errorf("library = %+v, want radarr applied and sonarr unavailable", body.Library)
		}
	})
}
