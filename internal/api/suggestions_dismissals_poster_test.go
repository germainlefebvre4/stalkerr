package api

import (
	"net/http"
	"testing"

	"github.com/glefebvre/stalkeer/internal/models"
)

func TestListDismissals_PosterOfStoredTitle(t *testing.T) {
	s := newSuggestionsSeed(t)
	server := NewServer()

	s.movie(603, "The Matrix")
	s.episode(1399, 1, "Pilot Show")
	s.episode(1399, 2, "Pilot Show")
	s.movie(604, "No Artwork")
	setPoster := func(model any, where string, id int, path string) {
		t.Helper()
		if err := s.db.Model(model).Where(where, id).Update("poster_path", path).Error; err != nil {
			t.Fatalf("set poster: %v", err)
		}
	}
	setPoster(&models.Movie{}, "tmdb_id = ?", 603, "/matrix.jpg")
	// Only the older episode has the artwork: the title shows it all the same.
	setPoster(&models.TVShow{}, "tmdb_id = ? AND episode = 1", 1399, "/pilot.jpg")
	for i, d := range []struct {
		mediaType string
		tmdbID    int
	}{{models.MediaTypeMovie, 603}, {models.MediaTypeTV, 1399}, {models.MediaTypeMovie, 604}, {models.MediaTypeMovie, 99999}} {
		s.dismissAt(d.mediaType, d.tmdbID, sgDaysAgo(i+1))
	}

	code, body, raw := listDismissals(t, server, "")
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	want := map[int]string{603: "/matrix.jpg", 1399: "/pilot.jpg", 604: "", 99999: ""}
	if len(body.Data) != len(want) {
		t.Fatalf("expected %d entries: %s", len(want), raw)
	}
	for _, e := range body.Data {
		got := ""
		if e.PosterPath != nil {
			got = *e.PosterPath
		}
		if got != want[e.TMDBID] {
			t.Errorf("tmdb %d: poster %q, want %q", e.TMDBID, got, want[e.TMDBID])
		}
	}
}
