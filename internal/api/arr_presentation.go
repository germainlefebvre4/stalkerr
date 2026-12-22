package api

import (
	"context"
	"strconv"
	"time"

	"github.com/glefebvre/stalkeer/internal/external/radarr"
	"github.com/glefebvre/stalkeer/internal/external/sonarr"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
)

// titleLookupTimeout bounds how long a detail panel waits for TMDB to present a
// title the playlist does not hold.
const titleLookupTimeout = 3 * time.Second

// lookupWithin returns what lookup answers, or false when it fails or takes too
// long. A late answer is dropped, but the TMDB client has cached it by then.
func lookupWithin[T any](ctx context.Context, lookup func() (T, error)) (T, bool) {
	type answer struct {
		value T
		err   error
	}
	done := make(chan answer, 1)
	go func() {
		value, err := lookup()
		done <- answer{value, err}
	}()

	ctx, cancel := context.WithTimeout(ctx, titleLookupTimeout)
	defer cancel()

	select {
	case a := <-done:
		return a.value, a.err == nil
	case <-ctx.Done():
		var none T
		return none, false
	}
}

// presentRadarrMovie describes a movie absent from the playlist from TMDB, in
// the configured language like a matched one. It returns nil when TMDB is off,
// does not answer, or Radarr holds no TMDB id.
func (s *Server) presentRadarrMovie(ctx context.Context, movie radarr.Movie) *MovieResponse {
	if s.tmdbClient == nil || movie.TMDBID <= 0 {
		return nil
	}
	details, ok := lookupWithin(ctx, func() (*tmdb.MovieDetails, error) {
		return s.tmdbClient.GetMovieDetails(movie.TMDBID)
	})
	if !ok {
		return nil
	}

	genres := tmdb.FormatGenres(details.Genres)
	return &MovieResponse{
		TMDBID:     movie.TMDBID,
		TMDBTitle:  details.Title,
		TMDBYear:   releaseYear(details.ReleaseDate),
		Genres:     &genres,
		Duration:   details.Runtime,
		PosterPath: details.PosterPath,
		Overview:   &details.Overview,
		IMDBID:     optionalString(movie.IMDBID),
	}
}

// presentSonarrSeries is presentRadarrMovie for a series none of whose episodes
// is in the playlist. A series Sonarr gives no TMDB id is looked up by its TVDB
// id.
func (s *Server) presentSonarrSeries(ctx context.Context, series sonarr.Series) *TVShowResponse {
	if s.tmdbClient == nil {
		return nil
	}
	details, ok := lookupWithin(ctx, func() (*tmdb.TVShowDetails, error) {
		tmdbID := series.TMDBID
		if tmdbID <= 0 && series.TvdbID > 0 {
			show, err := s.tmdbClient.FindTVShowByTVDBID(ctx, series.TvdbID)
			if err != nil || show == nil {
				return nil, err
			}
			tmdbID = show.ID
		}
		if tmdbID <= 0 {
			return nil, nil
		}
		return s.tmdbClient.GetTVShowDetails(tmdbID)
	})
	if !ok || details == nil {
		return nil
	}

	genres := tmdb.FormatGenres(details.Genres)
	response := &TVShowResponse{
		TMDBID:     details.ID,
		TMDBTitle:  details.Name,
		TMDBYear:   releaseYear(details.FirstAirDate),
		Genres:     &genres,
		PosterPath: details.PosterPath,
		Overview:   &details.Overview,
		IMDBID:     optionalString(series.IMDBID),
	}
	if series.TvdbID > 0 {
		response.TVDBID = &series.TvdbID
	}
	return response
}

// releaseYear reads the year of a TMDB date (YYYY-MM-DD), 0 when there is none.
func releaseYear(date string) int {
	if len(date) < 4 {
		return 0
	}
	year, _ := strconv.Atoi(date[:4])
	return year
}

func optionalString(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}
