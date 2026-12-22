package api

import (
	"context"
	"sync"
	"time"

	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/external/radarr"
	"github.com/glefebvre/stalkeer/internal/external/sonarr"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/retry"
	"github.com/glefebvre/stalkeer/internal/settings"
)

// Status of a Radarr or Sonarr library for one suggestions request.
const (
	// arrLibApplied: the library was read and its titles are excluded.
	arrLibApplied = "applied"
	// arrLibNotConfigured: the service has no URL or key; nothing to correlate.
	arrLibNotConfigured = "not_configured"
	// arrLibUnavailable: the service is configured but could not be read.
	arrLibUnavailable = "unavailable"
)

const (
	// arrLibSnapshotTTL is how long a library snapshot is reused.
	arrLibSnapshotTTL = 10 * time.Minute
	// arrLibFailureTTL is how long a failed read is remembered, so an
	// unreachable service is not retried (and waited for) on every request.
	arrLibFailureTTL = 30 * time.Second
	// arrLibFetchTimeout bounds one library read.
	arrLibFetchTimeout = 10 * time.Second
	// tvdbLookupChunk bounds the IN list used to map Sonarr TVDB ids to our
	// TMDB ids (SQLite allows 999 variables).
	tvdbLookupChunk = 500
)

// arrLibIDs holds the identifiers a service reports for its whole library.
type arrLibIDs struct {
	tmdb map[int]struct{}
	tvdb map[int]struct{}
}

// arrLibState is the outcome of reading one service.
type arrLibState struct {
	status string
	ids    arrLibIDs
}

// arrServiceLibrary caches one service's library. Its mutex is held while the
// library is read, so concurrent requests collapse into a single upstream call
// and the late ones reuse its result.
type arrServiceLibrary struct {
	mu          sync.Mutex
	fingerprint string
	fetchedAt   time.Time
	state       arrLibState
}

// arrLibCache holds the snapshots of both services.
type arrLibCache struct {
	radarr arrServiceLibrary
	sonarr arrServiceLibrary
	now    func() time.Time // replaceable in tests
}

func newArrLibCache() *arrLibCache {
	return &arrLibCache{now: time.Now}
}

// arrLibResult is the state of both libraries for one request.
type arrLibResult struct {
	radarr arrLibState
	sonarr arrLibState
}

// load returns the state of a service, reading its library only when the
// snapshot is missing, expired, or was taken with other credentials. A service
// without URL or key is not configured and is never contacted. After a failed
// read the previous snapshot is not reused: the state is "unavailable". When a
// read is needed but down reports true, it is not attempted: the state is also
// "unavailable" but is not remembered, so the first request after the service
// recovers reads it.
func (l *arrServiceLibrary) load(now time.Time, url, key string, down func() bool, fetch func(context.Context) (arrLibIDs, error)) arrLibState {
	if url == "" || key == "" {
		return arrLibState{status: arrLibNotConfigured}
	}
	fingerprint := url + "\x00" + key

	l.mu.Lock()
	defer l.mu.Unlock()

	if l.fingerprint == fingerprint && !l.fetchedAt.IsZero() {
		ttl := arrLibSnapshotTTL
		if l.state.status == arrLibUnavailable {
			ttl = arrLibFailureTTL
		}
		if age := now.Sub(l.fetchedAt); age >= 0 && age < ttl {
			return l.state
		}
	}

	if down() {
		return arrLibState{status: arrLibUnavailable}
	}

	ctx, cancel := context.WithTimeout(context.Background(), arrLibFetchTimeout)
	defer cancel()
	state := arrLibState{status: arrLibApplied}
	ids, err := fetch(ctx)
	if err != nil {
		state = arrLibState{status: arrLibUnavailable}
	} else {
		state.ids = ids
	}

	l.fingerprint = fingerprint
	l.fetchedAt = now
	l.state = state
	return state
}

// arrLibLookup reads both libraries through their snapshots, concurrently.
func (s *Server) arrLibLookup() arrLibResult {
	cfg := settings.Effective()
	now := s.library.now()

	var res arrLibResult
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		down := func() bool {
			return s.availability.radarr.blocks(cfg.Radarr.URL, cfg.Radarr.APIKey, "suggestions library")
		}
		res.radarr = s.library.radarr.load(now, cfg.Radarr.URL, cfg.Radarr.APIKey, down, func(ctx context.Context) (arrLibIDs, error) {
			client := radarr.New(radarr.Config{
				BaseURL:     cfg.Radarr.URL,
				APIKey:      cfg.Radarr.APIKey,
				Timeout:     arrLibFetchTimeout,
				RetryConfig: retry.Config{MaxAttempts: 1},
				Breaker:     s.radarrBreaker,
			})
			movies, err := client.GetAllMovies(ctx)
			if err != nil {
				return arrLibIDs{}, err
			}
			ids := arrLibIDs{tmdb: make(map[int]struct{}, len(movies))}
			for i := range movies {
				if movies[i].TMDBID > 0 {
					ids.tmdb[movies[i].TMDBID] = struct{}{}
				}
			}
			return ids, nil
		})
	}()
	go func() {
		defer wg.Done()
		down := func() bool {
			return s.availability.sonarr.blocks(cfg.Sonarr.URL, cfg.Sonarr.APIKey, "suggestions library")
		}
		res.sonarr = s.library.sonarr.load(now, cfg.Sonarr.URL, cfg.Sonarr.APIKey, down, func(ctx context.Context) (arrLibIDs, error) {
			client := sonarr.New(sonarr.Config{
				BaseURL:     cfg.Sonarr.URL,
				APIKey:      cfg.Sonarr.APIKey,
				Timeout:     arrLibFetchTimeout,
				RetryConfig: retry.Config{MaxAttempts: 1},
				Breaker:     s.sonarrBreaker,
			})
			series, err := client.GetAllSeries(ctx)
			if err != nil {
				return arrLibIDs{}, err
			}
			ids := arrLibIDs{tmdb: map[int]struct{}{}, tvdb: map[int]struct{}{}}
			for i := range series {
				if series[i].TMDBID > 0 {
					ids.tmdb[series[i].TMDBID] = struct{}{}
				}
				if series[i].TvdbID > 0 {
					ids.tvdb[series[i].TvdbID] = struct{}{}
				}
			}
			return ids, nil
		})
	}()
	wg.Wait()
	return res
}

// arrLibExclusions returns, per media type, the TMDB ids of the catalogue
// titles that Radarr or Sonarr already hold. Movies match on their TMDB id. A
// TV show matches on its TMDB id, or on its TVDB id when Sonarr knows that id:
// the second case is resolved with one indexed query on the TVDB ids Sonarr
// reports. Titles and years are never compared. A library that is not applied
// excludes nothing.
func arrLibExclusions(res arrLibResult) (movies, tv map[int]struct{}, err error) {
	movies = map[int]struct{}{}
	tv = map[int]struct{}{}

	if res.radarr.status == arrLibApplied {
		for id := range res.radarr.ids.tmdb {
			movies[id] = struct{}{}
		}
	}
	if res.sonarr.status != arrLibApplied {
		return movies, tv, nil
	}
	for id := range res.sonarr.ids.tmdb {
		tv[id] = struct{}{}
	}

	tvdbIDs := make([]int, 0, len(res.sonarr.ids.tvdb))
	for id := range res.sonarr.ids.tvdb {
		tvdbIDs = append(tvdbIDs, id)
	}
	db := database.Get()
	for start := 0; start < len(tvdbIDs); start += tvdbLookupChunk {
		end := min(start+tvdbLookupChunk, len(tvdbIDs))
		var tmdbIDs []int
		if err := db.Model(&models.TVShow{}).
			Where("tvdb_id IN ?", tvdbIDs[start:end]).
			Distinct().Pluck("tmdb_id", &tmdbIDs).Error; err != nil {
			return nil, nil, err
		}
		for _, id := range tmdbIDs {
			tv[id] = struct{}{}
		}
	}
	return movies, tv, nil
}
