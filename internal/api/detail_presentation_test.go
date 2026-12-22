package api

import (
	"testing"

	"github.com/glefebvre/stalkeer/internal/matcher"
	"github.com/glefebvre/stalkeer/internal/models"
)

func TestBuildContentInfo_PresentsTheWork(t *testing.T) {
	poster := "/poster.jpg"

	movie := buildContentInfo(models.ProcessedLine{ID: 7, Movie: &models.Movie{TMDBTitle: "Film", PosterPath: &poster}})
	if movie.ItemID != 7 || movie.Movie == nil || movie.Movie.PosterPath != &poster || movie.TVShow != nil {
		t.Errorf("movie content: got %+v", movie)
	}

	show := buildContentInfo(models.ProcessedLine{ID: 8, TVShow: &models.TVShow{TMDBTitle: "Show", PosterPath: &poster}})
	if show.ItemID != 8 || show.TVShow == nil || show.TVShow.PosterPath != &poster || show.Movie != nil {
		t.Errorf("series content: got %+v", show)
	}

	unmatched := buildContentInfo(models.ProcessedLine{ID: 9, TvgName: "Raw"})
	if unmatched.ItemID != 9 || unmatched.Movie != nil || unmatched.TVShow != nil {
		t.Errorf("unmatched content: got %+v", unmatched)
	}
}

func TestPresentingEpisode_PrefersOneWithAPoster(t *testing.T) {
	poster := "/poster.jpg"

	if got := presentingEpisode([]matcher.SeriesEpisodeMatch{{}}); got != nil {
		t.Errorf("no matched episode: expected nil, got %+v", got)
	}

	got := presentingEpisode([]matcher.SeriesEpisodeMatch{
		{TVShow: &models.TVShow{TMDBTitle: "bare"}},
		{},
		{TVShow: &models.TVShow{TMDBTitle: "illustrated", PosterPath: &poster}},
	})
	if got == nil || got.TMDBTitle != "illustrated" {
		t.Errorf("expected the episode with a poster, got %+v", got)
	}
}
