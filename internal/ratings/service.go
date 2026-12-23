// Package ratings resolves, caches and serves the TMDB user score, the IMDb
// score and the Rotten Tomatoes critic/audience scores of a movie or TV show.
//
// Scores are cached per (media type, TMDB id) in the media_ratings table, so
// every episode of a series shares one row and one upstream lookup. The two
// sources are cached and refreshed independently:
//
//   - the TMDB score comes from the existing TMDB client and needs no extra
//     credential;
//   - the Rotten Tomatoes and IMDb scores come from MDBList and need an
//     optional API key, read from settings.Effective() on every call so a key set from the
//     UI takes effect without a restart.
//
// Freshness rules (see the media-ratings spec): a cached part is fresh for
// 72 hours; when an MDBList refresh fails, a cached value younger than
// 7 days is served instead, and a value older than 7 days is never served.
// Transient failures are never cached; "unknown title" answers are.
package ratings

import (
	"errors"
	"fmt"
	"time"

	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/external/mdblist"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/settings"
	"golang.org/x/sync/singleflight"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	// FreshFor is how long a cached source stays fresh.
	FreshFor = 72 * time.Hour
	// MaxStale is the oldest cached Rotten Tomatoes value that may ever be
	// served (MDBList's caching allowance).
	MaxStale = 7 * 24 * time.Hour

	// freshThreshold is the score from which a Tomatometer counts as fresh.
	freshThreshold = 60
)

// RTStatus describes the state of the Rotten Tomatoes part of a result. It is
// informational: the UI never surfaces an error for it.
type RTStatus string

const (
	StatusOK            RTStatus = "ok"
	StatusNotConfigured RTStatus = "not_configured"
	StatusUnavailable   RTStatus = "unavailable"
)

// Score is an integer percentage with an optional vote count.
type Score struct {
	Percent int
	Votes   *int
}

// Result is what a lookup returns. Every score is optional.
type Result struct {
	TMDB             *Score
	Tomatometer      *Score
	TomatometerFresh bool
	Popcornmeter     *Score
	// IMDb comes from MDBList, so it shares RTStatus and the Rotten Tomatoes
	// freshness rules.
	IMDb *Score
	// RTPath is a validated relative Rotten Tomatoes path, or empty.
	RTPath   string
	RTStatus RTStatus
}

// TMDBSource is the part of the TMDB client the service needs.
type TMDBSource interface {
	GetMovieDetails(movieID int) (*tmdb.MovieDetails, error)
	GetTVShowDetails(tvShowID int) (*tmdb.TVShowDetails, error)
}

// RTSource is the part of the MDBList client the service needs.
type RTSource interface {
	GetMovieRatings(tmdbID int) (*mdblist.Ratings, error)
	GetShowRatings(tmdbID int) (*mdblist.Ratings, error)
}

// Service looks ratings up and keeps the cache. It is safe for concurrent use.
type Service struct {
	// tmdbSource returns the TMDB client, or nil when TMDB is disabled or has
	// no key. It is a function so the API server can keep owning that client.
	tmdbSource func() TMDBSource
	// apiKey returns the MDBList key currently in effect ("" = not configured).
	apiKey func() string
	// newRT builds an MDBList client for a key (one per refresh).
	newRT func(apiKey string) RTSource
	now   func() time.Time

	group singleflight.Group
}

// NewService returns a Service. tmdbSource may be nil, or return nil, when
// TMDB is unavailable.
func NewService(tmdbSource func() TMDBSource) *Service {
	if tmdbSource == nil {
		tmdbSource = func() TMDBSource { return nil }
	}
	return &Service{
		tmdbSource: tmdbSource,
		apiKey:     func() string { return settings.Effective().MDBList.APIKey },
		newRT:      func(key string) RTSource { return mdblist.NewClient(key) },
		now:        time.Now,
	}
}

// Get returns the ratings of a movie (models.MediaTypeMovie) or a TV show
// (models.MediaTypeTV) by TMDB id. It never fails: an unavailable source is
// simply absent from the result.
func (s *Service) Get(mediaType string, tmdbID int) Result {
	db := database.Get()
	var row *models.MediaRating
	if db != nil {
		row = loadRow(db, mediaType, tmdbID)
	}

	// The two sources are independent upstream calls: run them together so the
	// slower one (MDBList, up to its timeout) does not add to the other.
	tmdbCh := make(chan *Score, 1)
	go func() { tmdbCh <- s.tmdbPart(db, mediaType, tmdbID, row) }()

	var res Result
	res.RTStatus = s.rtPart(db, mediaType, tmdbID, row, &res)
	res.TMDB = <-tmdbCh
	return res
}

// --- TMDB part --------------------------------------------------------------

func (s *Service) tmdbPart(db *gorm.DB, mediaType string, tmdbID int, row *models.MediaRating) *Score {
	src := s.tmdbSource()
	if src == nil {
		return nil
	}
	if row != nil && s.fresh(row.TMDBFetchedAt) {
		return scoreOf(row.TMDBScore, row.TMDBVotes)
	}

	v, err, _ := s.group.Do(tmdbKey(mediaType, tmdbID), func() (interface{}, error) {
		// A concurrent caller may have refreshed the row since we read it.
		if db != nil {
			if cur := loadRow(db, mediaType, tmdbID); cur != nil && s.fresh(cur.TMDBFetchedAt) {
				return scoreOf(cur.TMDBScore, cur.TMDBVotes), nil
			}
		}
		return s.fetchTMDB(db, src, mediaType, tmdbID)
	})
	if err != nil {
		return nil
	}
	score, ok := v.(*Score)
	if !ok {
		return nil
	}
	return score
}

// ErrTMDBUnavailable is returned by RefreshTMDB when TMDB is disabled or has
// no API key.
var ErrTMDBUnavailable = errors.New("ratings: TMDB is not available")

// RefreshTMDB fetches the TMDB score of a movie (models.MediaTypeMovie) or a
// TV show (models.MediaTypeTV) and stores it in the ratings cache, whatever
// the age of the cached value. It touches TMDB only: MDBList is never queried,
// its credential is never read and the Rotten Tomatoes columns of the row are
// left as they are.
//
// It returns the stored score, nil when TMDB holds no usable votes (that
// outcome is cached as "no data"), or an error when the lookup failed (nothing
// is stored then). It shares the singleflight key of the lazy lookup, so a
// concurrent Get of the same title collapses into one TMDB request.
func (s *Service) RefreshTMDB(mediaType string, tmdbID int) (*Score, error) {
	src := s.tmdbSource()
	if src == nil {
		return nil, ErrTMDBUnavailable
	}
	db := database.Get()
	v, err, _ := s.group.Do(tmdbKey(mediaType, tmdbID), func() (interface{}, error) {
		return s.fetchTMDB(db, src, mediaType, tmdbID)
	})
	if err != nil {
		return nil, err
	}
	score, _ := v.(*Score)
	return score, nil
}

// fetchTMDB looks one title up on TMDB, converts the answer to the stored
// percentage (zero votes means no score) and persists it. It is the single
// implementation shared by the lazy per-item path and the batch refresh, so
// conversion and storage cannot diverge. A failure stores nothing.
func (s *Service) fetchTMDB(db *gorm.DB, src TMDBSource, mediaType string, tmdbID int) (interface{}, error) {
	var average float64
	var votes int
	var err error
	if mediaType == models.MediaTypeMovie {
		var d *tmdb.MovieDetails
		if d, err = src.GetMovieDetails(tmdbID); err == nil {
			average, votes = d.VoteAverage, d.VoteCount
		}
	} else {
		var d *tmdb.TVShowDetails
		if d, err = src.GetTVShowDetails(tmdbID); err == nil {
			average, votes = d.VoteAverage, d.VoteCount
		}
	}
	if err != nil {
		logger.AppLogger().WithFields(map[string]interface{}{
			"media_type": mediaType, "tmdb_id": tmdbID, "error": err.Error(),
		}).Debug("ratings: TMDB lookup failed")
		return (*Score)(nil), err
	}

	var score *Score
	if percent, ok := tmdb.UserScorePercent(average, votes); ok {
		v := votes
		score = &Score{Percent: percent, Votes: &v}
	}
	if db != nil {
		s.persistTMDB(db, mediaType, tmdbID, score)
	}
	return score, nil
}

func tmdbKey(mediaType string, tmdbID int) string {
	return fmt.Sprintf("tmdb:%s:%d", mediaType, tmdbID)
}

func (s *Service) persistTMDB(db *gorm.DB, mediaType string, tmdbID int, score *Score) {
	now := s.now()
	row := models.MediaRating{MediaType: mediaType, TMDBID: tmdbID, TMDBFetchedAt: &now}
	if score != nil {
		p, v := score.Percent, score.Votes
		row.TMDBScore, row.TMDBVotes = &p, v
	}
	upsert(db, &row, []string{"tmdb_score", "tmdb_votes", "tmdb_fetched_at", "updated_at"})
}

// --- Rotten Tomatoes part ---------------------------------------------------

// rtData is the MDBList slice of a result: Rotten Tomatoes and IMDb.
type rtData struct {
	tomatometer *Score
	fresh       bool
	popcorn     *Score
	imdb        *Score
	path        string
}

// rtPart fills the Rotten Tomatoes fields of res and returns their status.
func (s *Service) rtPart(db *gorm.DB, mediaType string, tmdbID int, row *models.MediaRating, res *Result) RTStatus {
	key := s.apiKey()
	if key == "" {
		return StatusNotConfigured
	}

	if row != nil && s.mdblistFresh(row) {
		applyRT(res, rtFromRow(row))
		return StatusOK
	}

	v, _, _ := s.group.Do(fmt.Sprintf("rt:%s:%d", mediaType, tmdbID), func() (interface{}, error) {
		if db != nil {
			if cur := loadRow(db, mediaType, tmdbID); cur != nil && s.mdblistFresh(cur) {
				return rtOutcome{kind: mdblist.KindOK, data: rtFromRow(cur)}, nil
			}
		}
		return s.refreshRT(db, key, mediaType, tmdbID), nil
	})
	out := v.(rtOutcome)

	switch out.kind {
	case mdblist.KindOK, mdblist.KindNotFound:
		applyRT(res, out.data)
		return StatusOK
	case mdblist.KindUnauthorized:
		// A rejected key says nothing about the title: serve nothing.
		return StatusUnavailable
	default:
		// Rate limit, timeout, 5xx: fall back to the cache while it is still
		// within MDBList's 7-day allowance, otherwise show nothing.
		if cached := s.latestRow(db, mediaType, tmdbID, row); cached != nil &&
			cached.MDBListFetchedAt != nil && s.now().Sub(*cached.MDBListFetchedAt) < MaxStale {
			applyRT(res, rtFromRow(cached))
		}
		return StatusUnavailable
	}
}

type rtOutcome struct {
	kind mdblist.Kind
	data rtData
}

func (s *Service) refreshRT(db *gorm.DB, key, mediaType string, tmdbID int) rtOutcome {
	client := s.newRT(key)
	var (
		r   *mdblist.Ratings
		err error
	)
	if mediaType == models.MediaTypeMovie {
		r, err = client.GetMovieRatings(tmdbID)
	} else {
		r, err = client.GetShowRatings(tmdbID)
	}

	kind := mdblist.KindOf(err)
	switch kind {
	case mdblist.KindOK:
		data := rtFromRatings(r)
		if db != nil {
			s.persistRT(db, mediaType, tmdbID, data)
		}
		return rtOutcome{kind: kind, data: data}
	case mdblist.KindNotFound:
		// A successful "unknown title" is cached so it costs one call per 72h.
		if db != nil {
			s.persistRT(db, mediaType, tmdbID, rtData{})
		}
		return rtOutcome{kind: kind}
	default:
		// Transient or credential failure: nothing is written.
		return rtOutcome{kind: kind}
	}
}

func (s *Service) persistRT(db *gorm.DB, mediaType string, tmdbID int, d rtData) {
	now := s.now()
	row := models.MediaRating{MediaType: mediaType, TMDBID: tmdbID, MDBListFetchedAt: &now, RTPath: d.path, IMDbFetched: true}
	if d.imdb != nil {
		p := d.imdb.Percent
		row.IMDbScore, row.IMDbVotes = &p, d.imdb.Votes
	}
	if d.tomatometer != nil {
		p, f := d.tomatometer.Percent, d.fresh
		row.RTCriticsScore, row.RTCriticsVotes, row.RTCriticsFresh = &p, d.tomatometer.Votes, &f
	}
	if d.popcorn != nil {
		p := d.popcorn.Percent
		row.RTAudienceScore, row.RTAudienceVotes = &p, d.popcorn.Votes
	}
	upsert(db, &row, []string{
		"rt_critics_score", "rt_critics_votes", "rt_critics_fresh",
		"rt_audience_score", "rt_audience_votes", "rt_path",
		"imdb_score", "imdb_votes", "imdb_fetched",
		"mdblist_fetched_at", "updated_at",
	})
}

// latestRow prefers the row read at the start of the call, reloading it only
// when there was none (a concurrent refresh may have just created it).
func (s *Service) latestRow(db *gorm.DB, mediaType string, tmdbID int, row *models.MediaRating) *models.MediaRating {
	if row != nil || db == nil {
		return row
	}
	return loadRow(db, mediaType, tmdbID)
}

func rtFromRatings(r *mdblist.Ratings) rtData {
	var d rtData
	if r == nil {
		return d
	}
	if r.Tomatometer != nil {
		d.tomatometer = &Score{Percent: r.Tomatometer.Percent, Votes: r.Tomatometer.Votes}
		d.fresh = r.Tomatometer.Percent >= freshThreshold
	}
	if r.Popcornmeter != nil {
		d.popcorn = &Score{Percent: r.Popcornmeter.Percent, Votes: r.Popcornmeter.Votes}
	}
	if r.IMDb != nil {
		d.imdb = &Score{Percent: r.IMDb.Percent, Votes: r.IMDb.Votes}
	}
	d.path = r.Path
	return d
}

func rtFromRow(row *models.MediaRating) rtData {
	d := rtData{
		tomatometer: scoreOf(row.RTCriticsScore, row.RTCriticsVotes),
		popcorn:     scoreOf(row.RTAudienceScore, row.RTAudienceVotes),
		imdb:        scoreOf(row.IMDbScore, row.IMDbVotes),
		path:        row.RTPath,
	}
	if d.tomatometer != nil {
		if row.RTCriticsFresh != nil {
			d.fresh = *row.RTCriticsFresh
		} else {
			d.fresh = d.tomatometer.Percent >= freshThreshold
		}
	}
	return d
}

func applyRT(res *Result, d rtData) {
	res.Tomatometer, res.TomatometerFresh = d.tomatometer, d.fresh
	res.Popcornmeter = d.popcorn
	res.IMDb = d.imdb
	res.RTPath = d.path
}

// --- helpers ----------------------------------------------------------------

func (s *Service) fresh(fetchedAt *time.Time) bool {
	return fetchedAt != nil && s.now().Sub(*fetchedAt) < FreshFor
}

// mdblistFresh also requires the row to have been written with the IMDb score
// read: an older row is refreshed once instead of hiding IMDb for 72 hours. It
// remains usable as a fallback when that refresh fails.
func (s *Service) mdblistFresh(row *models.MediaRating) bool {
	return row.IMDbFetched && s.fresh(row.MDBListFetchedAt)
}

func scoreOf(percent, votes *int) *Score {
	if percent == nil {
		return nil
	}
	return &Score{Percent: *percent, Votes: votes}
}

func loadRow(db *gorm.DB, mediaType string, tmdbID int) *models.MediaRating {
	var row models.MediaRating
	if err := db.Where("media_type = ? AND tmdb_id = ?", mediaType, tmdbID).First(&row).Error; err != nil {
		return nil
	}
	return &row
}

// upsert inserts row, or on a (media_type, tmdb_id) conflict updates only the
// given columns, so the two sources never overwrite each other's data.
func upsert(db *gorm.DB, row *models.MediaRating, columns []string) {
	err := db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "media_type"}, {Name: "tmdb_id"}},
		DoUpdates: clause.AssignmentColumns(columns),
	}).Create(row).Error
	if err != nil {
		// The cache is an optimisation: a write failure must not fail the request.
		logger.AppLogger().WithFields(map[string]interface{}{
			"media_type": row.MediaType, "tmdb_id": row.TMDBID, "error": err.Error(),
		}).Warn("ratings: failed to update cache")
	}
}
