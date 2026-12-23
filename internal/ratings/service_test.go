package ratings

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/config"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/external/mdblist"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/settings"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

// --- fakes ------------------------------------------------------------------

type fakeTMDB struct {
	calls   int32
	average float64
	votes   int
	err     error
	delay   time.Duration
}

func (f *fakeTMDB) GetMovieDetails(id int) (*tmdb.MovieDetails, error) {
	atomic.AddInt32(&f.calls, 1)
	time.Sleep(f.delay)
	if f.err != nil {
		return nil, f.err
	}
	return &tmdb.MovieDetails{ID: id, VoteAverage: f.average, VoteCount: f.votes}, nil
}

func (f *fakeTMDB) GetTVShowDetails(id int) (*tmdb.TVShowDetails, error) {
	atomic.AddInt32(&f.calls, 1)
	time.Sleep(f.delay)
	if f.err != nil {
		return nil, f.err
	}
	return &tmdb.TVShowDetails{ID: id, VoteAverage: f.average, VoteCount: f.votes}, nil
}

type fakeRT struct {
	calls   int32
	ratings *mdblist.Ratings
	err     error
	delay   time.Duration
	keys    []string
	mu      sync.Mutex
}

func (f *fakeRT) respond() (*mdblist.Ratings, error) {
	atomic.AddInt32(&f.calls, 1)
	time.Sleep(f.delay)
	return f.ratings, f.err
}
func (f *fakeRT) GetMovieRatings(int) (*mdblist.Ratings, error) { return f.respond() }
func (f *fakeRT) GetShowRatings(int) (*mdblist.Ratings, error)  { return f.respond() }

func ip(i int) *int { return &i }

func mobland() *mdblist.Ratings {
	return &mdblist.Ratings{
		Tomatometer:  &mdblist.Score{Percent: 84, Votes: ip(68)},
		Popcornmeter: &mdblist.Score{Percent: 76, Votes: ip(1000)},
		Path:         "/tv/mobland",
	}
}

// --- harness ----------------------------------------------------------------

type harness struct {
	svc   *Service
	db    *gorm.DB
	tmdb  *fakeTMDB
	rt    *fakeRT
	key   *string
	clock *time.Time
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: gormlogger.Default.LogMode(gormlogger.Silent)})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	if err := db.AutoMigrate(&models.MediaRating{}, &models.SettingsOverride{}, &models.M3USourceConfig{}, &models.BandwidthScheduleWindow{}); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	if sqlDB, err := db.DB(); err == nil {
		sqlDB.SetMaxOpenConns(1)
	}
	database.SetDB(db)
	t.Cleanup(func() { database.SetDB(nil) })

	h := &harness{db: db, tmdb: &fakeTMDB{average: 8.6, votes: 1386}, rt: &fakeRT{ratings: mobland()}}
	key := "key"
	clock := time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC)
	h.key, h.clock = &key, &clock

	h.svc = NewService(func() TMDBSource { return h.tmdb })
	h.svc.apiKey = func() string { return *h.key }
	h.svc.newRT = func(k string) RTSource {
		h.rt.mu.Lock()
		h.rt.keys = append(h.rt.keys, k)
		h.rt.mu.Unlock()
		return h.rt
	}
	h.svc.now = func() time.Time { return *h.clock }
	return h
}

func (h *harness) advance(d time.Duration) { *h.clock = h.clock.Add(d) }

func (h *harness) row(t *testing.T) models.MediaRating {
	t.Helper()
	var r models.MediaRating
	if err := h.db.Where("media_type = ? AND tmdb_id = ?", models.MediaTypeTV, 247718).First(&r).Error; err != nil {
		t.Fatalf("expected a cache row: %v", err)
	}
	return r
}

func (h *harness) rowCount(t *testing.T) int64 {
	var n int64
	h.db.Model(&models.MediaRating{}).Count(&n)
	return n
}

func (h *harness) get() Result { return h.svc.Get(models.MediaTypeTV, 247718) }

// --- tests ------------------------------------------------------------------

func TestGet_AllThreeScores(t *testing.T) {
	h := newHarness(t)
	res := h.get()

	if res.TMDB == nil || res.TMDB.Percent != 86 || *res.TMDB.Votes != 1386 {
		t.Errorf("tmdb = %+v, want 86%% / 1386", res.TMDB)
	}
	if res.Tomatometer == nil || res.Tomatometer.Percent != 84 || !res.TomatometerFresh {
		t.Errorf("tomatometer = %+v fresh=%v, want 84%% fresh", res.Tomatometer, res.TomatometerFresh)
	}
	if res.Popcornmeter == nil || res.Popcornmeter.Percent != 76 {
		t.Errorf("popcornmeter = %+v, want 76%%", res.Popcornmeter)
	}
	if res.RTPath != "/tv/mobland" || res.RTStatus != StatusOK {
		t.Errorf("path=%q status=%q, want /tv/mobland ok", res.RTPath, res.RTStatus)
	}
}

func TestGet_MovieUsesMovieLookups(t *testing.T) {
	h := newHarness(t)
	res := h.svc.Get(models.MediaTypeMovie, 603)
	if res.TMDB == nil || res.Tomatometer == nil {
		t.Fatalf("expected scores for a movie, got %+v", res)
	}
	var n int64
	h.db.Model(&models.MediaRating{}).Where("media_type = ? AND tmdb_id = ?", models.MediaTypeMovie, 603).Count(&n)
	if n != 1 {
		t.Errorf("expected one movie cache row, got %d", n)
	}
}

func TestGet_RottenTomatoesRottenFlag(t *testing.T) {
	h := newHarness(t)
	h.rt.ratings = &mdblist.Ratings{Tomatometer: &mdblist.Score{Percent: 45}, Popcornmeter: &mdblist.Score{Percent: 38}}
	res := h.get()
	if res.Tomatometer == nil || res.TomatometerFresh {
		t.Errorf("45%% must be rotten, got %+v fresh=%v", res.Tomatometer, res.TomatometerFresh)
	}
	// 60 is the threshold: fresh.
	h.advance(FreshFor + time.Hour)
	h.rt.ratings = &mdblist.Ratings{Tomatometer: &mdblist.Score{Percent: 60}}
	if res := h.get(); !res.TomatometerFresh {
		t.Error("60% must be fresh")
	}
}

func TestFreshCacheHitMakesNoUpstreamCall(t *testing.T) {
	h := newHarness(t)
	h.get()
	h.advance(71 * time.Hour)
	res := h.get()

	if h.tmdb.calls != 1 || h.rt.calls != 1 {
		t.Errorf("upstream calls tmdb=%d rt=%d, want 1/1 (second read served from cache)", h.tmdb.calls, h.rt.calls)
	}
	if res.Tomatometer == nil || res.TMDB == nil || res.Popcornmeter == nil {
		t.Errorf("cached result incomplete: %+v", res)
	}
}

func TestStaleCacheIsRefreshed(t *testing.T) {
	h := newHarness(t)
	h.get()
	h.advance(73 * time.Hour)
	h.rt.ratings = &mdblist.Ratings{Tomatometer: &mdblist.Score{Percent: 90}, Path: "/tv/mobland"}
	h.tmdb.average, h.tmdb.votes = 9.0, 2000

	res := h.get()
	if h.tmdb.calls != 2 || h.rt.calls != 2 {
		t.Errorf("calls tmdb=%d rt=%d, want 2/2 after expiry", h.tmdb.calls, h.rt.calls)
	}
	if res.Tomatometer.Percent != 90 || res.TMDB.Percent != 90 {
		t.Errorf("refreshed values not served: %+v %+v", res.Tomatometer, res.TMDB)
	}
	if res.Popcornmeter != nil {
		t.Errorf("popcornmeter must be replaced by the new (absent) value, got %+v", res.Popcornmeter)
	}
	if h.rowCount(t) != 1 {
		t.Errorf("cache must be updated in place, got %d rows", h.rowCount(t))
	}
}

func TestMDBListFailureServesCacheUnderSevenDays(t *testing.T) {
	for name, err := range map[string]error{
		"timeout/unavailable": &mdblist.Error{Kind: mdblist.KindUnavailable},
		"rate limited":        &mdblist.Error{Kind: mdblist.KindRateLimited, RetryAfter: time.Minute},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			h.get()
			h.advance(5 * 24 * time.Hour)
			h.rt.err, h.rt.ratings = err, nil

			res := h.get()
			if res.Tomatometer == nil || res.Tomatometer.Percent != 84 || res.Popcornmeter == nil {
				t.Errorf("expected the cached RT scores, got %+v", res)
			}
			if res.RTStatus != StatusUnavailable {
				t.Errorf("status = %q, want unavailable", res.RTStatus)
			}
		})
	}
}

func TestMDBListFailureNeverServesCacheOlderThanSevenDays(t *testing.T) {
	h := newHarness(t)
	h.get()
	h.advance(7*24*time.Hour + time.Minute)
	h.rt.err, h.rt.ratings = &mdblist.Error{Kind: mdblist.KindUnavailable}, nil

	res := h.get()
	if res.Tomatometer != nil || res.Popcornmeter != nil || res.RTPath != "" {
		t.Errorf("RT data older than 7 days must not be served: %+v", res)
	}
	if res.TMDB == nil {
		t.Error("TMDB score must still be served")
	}
}

func TestMDBListFailureWithoutCacheStoresNothing(t *testing.T) {
	h := newHarness(t)
	h.rt.err, h.rt.ratings = &mdblist.Error{Kind: mdblist.KindUnavailable}, nil

	res := h.get()
	if res.TMDB == nil || res.Tomatometer != nil {
		t.Errorf("want TMDB only, got %+v", res)
	}
	if h.row(t).MDBListFetchedAt != nil {
		t.Error("a transient failure must not be cached as 'no data'")
	}

	// The next call retries upstream.
	h.rt.err, h.rt.ratings = nil, mobland()
	if res := h.get(); res.Tomatometer == nil {
		t.Error("expected the retry to succeed and serve RT data")
	}
}

func TestUnauthorizedKeyOmitsRTEvenWithCache(t *testing.T) {
	h := newHarness(t)
	h.get()
	h.advance(80 * time.Hour)
	h.rt.err, h.rt.ratings = &mdblist.Error{Kind: mdblist.KindUnauthorized, StatusCode: 401}, nil

	res := h.get()
	if res.Tomatometer != nil || res.Popcornmeter != nil {
		t.Errorf("RT must be omitted for a rejected key: %+v", res)
	}
	if res.RTStatus != StatusUnavailable {
		t.Errorf("status = %q, want unavailable", res.RTStatus)
	}
}

func TestUnknownTitleIsCachedNegatively(t *testing.T) {
	h := newHarness(t)
	h.rt.err, h.rt.ratings = &mdblist.Error{Kind: mdblist.KindNotFound, StatusCode: 404}, nil

	res := h.get()
	if res.Tomatometer != nil || res.RTStatus != StatusOK {
		t.Errorf("unknown title: want no RT scores and status ok, got %+v", res)
	}
	h.advance(time.Hour)
	h.get()
	if h.rt.calls != 1 {
		t.Errorf("rt calls = %d, want 1: the 'unknown title' answer must be cached", h.rt.calls)
	}

	h.advance(FreshFor)
	h.get()
	if h.rt.calls != 2 {
		t.Errorf("rt calls = %d, want 2 after the negative entry expired", h.rt.calls)
	}
}

func TestSuccessfulAnswerWithoutRTDataIsCached(t *testing.T) {
	h := newHarness(t)
	h.rt.ratings = &mdblist.Ratings{}
	h.get()
	h.get()
	if h.rt.calls != 1 {
		t.Errorf("rt calls = %d, want 1", h.rt.calls)
	}
}

func TestNoMDBListKey_ReturnsTMDBOnlyAndNeverCallsMDBList(t *testing.T) {
	h := newHarness(t)
	*h.key = ""

	res := h.get()
	if res.TMDB == nil || res.Tomatometer != nil || res.Popcornmeter != nil {
		t.Errorf("want TMDB only, got %+v", res)
	}
	if res.RTStatus != StatusNotConfigured {
		t.Errorf("status = %q, want not_configured", res.RTStatus)
	}
	if h.rt.calls != 0 {
		t.Errorf("MDBList called %d times without a key", h.rt.calls)
	}
}

func TestNilTMDBSourceStillServesRottenTomatoes(t *testing.T) {
	h := newHarness(t)
	h.svc.tmdbSource = func() TMDBSource { return nil }

	res := h.get()
	if res.TMDB != nil {
		t.Errorf("TMDB score must be omitted when TMDB is disabled, got %+v", res.TMDB)
	}
	if res.Tomatometer == nil || res.Popcornmeter == nil {
		t.Errorf("RT scores must still be served, got %+v", res)
	}
}

func TestNilTMDBSourceAndNoKey_EmptyResult(t *testing.T) {
	h := newHarness(t)
	h.svc.tmdbSource = func() TMDBSource { return nil }
	*h.key = ""
	res := h.get()
	if res.TMDB != nil || res.Tomatometer != nil || res.Popcornmeter != nil || res.RTStatus != StatusNotConfigured {
		t.Errorf("unexpected result %+v", res)
	}
}

func TestTMDBFailureOmitsTMDBScoreOnly(t *testing.T) {
	h := newHarness(t)
	h.tmdb.err = errors.New("boom")

	res := h.get()
	if res.TMDB != nil {
		t.Errorf("TMDB must be omitted on failure, got %+v", res.TMDB)
	}
	if res.Tomatometer == nil {
		t.Error("RT must still be served")
	}
	if h.row(t).TMDBFetchedAt != nil {
		t.Error("a TMDB failure must not be cached")
	}
}

func TestTMDBZeroVotesOmitsScore(t *testing.T) {
	h := newHarness(t)
	h.tmdb.average, h.tmdb.votes = 0, 0
	if res := h.get(); res.TMDB != nil {
		t.Errorf("zero votes must not yield a 0%% score, got %+v", res.TMDB)
	}
	h.get()
	if h.tmdb.calls != 1 {
		t.Errorf("tmdb calls = %d, want 1 (zero-vote answer is a valid cached result)", h.tmdb.calls)
	}
}

func TestSourcesRefreshIndependently(t *testing.T) {
	h := newHarness(t)
	*h.key = "" // first lookup without MDBList: only TMDB cached
	h.get()
	h.advance(time.Hour)

	*h.key = "key"
	res := h.get()

	if h.tmdb.calls != 1 {
		t.Errorf("tmdb calls = %d, want 1: its fresh part must not be refetched because MDBList was just configured", h.tmdb.calls)
	}
	if h.rt.calls != 1 || res.Tomatometer == nil {
		t.Errorf("rt calls=%d tomato=%+v, want the RT part fetched now", h.rt.calls, res.Tomatometer)
	}
	if r := h.row(t); r.TMDBScore == nil || r.RTCriticsScore == nil {
		t.Errorf("both parts must coexist in the row: %+v", r)
	}
}

func TestConcurrentRequestsShareOneUpstreamLookupPerSource(t *testing.T) {
	h := newHarness(t)
	h.tmdb.delay = 100 * time.Millisecond
	h.rt.delay = 100 * time.Millisecond

	var wg sync.WaitGroup
	results := make([]Result, 8)
	for i := range results {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			results[i] = h.get()
		}(i)
	}
	wg.Wait()

	if h.tmdb.calls != 1 || h.rt.calls != 1 {
		t.Errorf("upstream calls tmdb=%d rt=%d, want exactly 1 each", h.tmdb.calls, h.rt.calls)
	}
	for i, r := range results {
		if r.TMDB == nil || r.Tomatometer == nil || r.Popcornmeter == nil {
			t.Errorf("result %d incomplete: %+v", i, r)
		}
	}
}

func TestTwoEpisodesOfOneSeriesShareTheLookup(t *testing.T) {
	h := newHarness(t)
	// Both episodes resolve to the same (tv, tmdb_id): the second is a cache hit.
	h.svc.Get(models.MediaTypeTV, 247718)
	h.svc.Get(models.MediaTypeTV, 247718)
	if h.tmdb.calls != 1 || h.rt.calls != 1 {
		t.Errorf("calls tmdb=%d rt=%d, want 1/1", h.tmdb.calls, h.rt.calls)
	}
}

// 4.3: the key is read from settings.Effective() on every call, so a key set
// through the settings API applies without rebuilding the service/server.
func TestKeyReadFromEffectiveSettingsOnEachCall(t *testing.T) {
	h := newHarness(t)
	h.svc = NewService(func() TMDBSource { return h.tmdb })
	h.svc.newRT = func(k string) RTSource {
		h.rt.mu.Lock()
		h.rt.keys = append(h.rt.keys, k)
		h.rt.mu.Unlock()
		return h.rt
	}
	h.svc.now = func() time.Time { return *h.clock }
	if err := h.db.AutoMigrate(&models.SettingsOverride{}); err != nil {
		t.Fatal(err)
	}
	config.SetConfig(&config.Config{})

	if res := h.get(); res.RTStatus != StatusNotConfigured || h.rt.calls != 0 {
		t.Fatalf("without a key: status=%q calls=%d, want not_configured/0", res.RTStatus, h.rt.calls)
	}

	if err := settings.SetOverride("mdblist.api_key", json.RawMessage(`"first-key"`)); err != nil {
		t.Fatal(err)
	}
	if res := h.get(); res.Tomatometer == nil || res.RTStatus != StatusOK {
		t.Fatalf("after setting the key: %+v", res)
	}

	h.advance(FreshFor + time.Hour)
	if err := settings.SetOverride("mdblist.api_key", json.RawMessage(`"second-key"`)); err != nil {
		t.Fatal(err)
	}
	h.get()

	h.rt.mu.Lock()
	defer h.rt.mu.Unlock()
	if len(h.rt.keys) != 2 || h.rt.keys[0] != "first-key" || h.rt.keys[1] != "second-key" {
		t.Errorf("keys used = %v, want [first-key second-key]", h.rt.keys)
	}
}

// The real clients, end to end against fake upstreams: the key reaches only
// MDBList, and the whole pipeline produces the documented values.
func TestEndToEndWithRealClients(t *testing.T) {
	h := newHarness(t)

	var gotKey string
	mdb := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotKey = r.URL.Query().Get("apikey")
		w.Write([]byte(`{"ratings":[{"source":"tomatoes","score":84,"votes":68,"url":"/tv/mobland"},{"source":"popcorn","score":76,"votes":1000}]}`))
	}))
	defer mdb.Close()
	mdblist.SetBaseURL(mdb.URL)
	defer mdblist.SetBaseURL("https://api.mdblist.com")
	mdblist.ResetBackoff()

	tm := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"id":247718,"vote_average":8.6,"vote_count":1386}`))
	}))
	defer tm.Close()
	tmdb.SetBaseURL(tm.URL)
	defer tmdb.SetBaseURL("https://api.themoviedb.org/3")
	client := tmdb.NewClient(tmdb.Config{APIKey: "tmdb-key", Timeout: 5 * time.Second})

	h.svc.tmdbSource = func() TMDBSource { return client }
	h.svc.newRT = func(k string) RTSource { return mdblist.NewClient(k) }
	*h.key = "the-mdblist-key"

	res := h.get()
	if gotKey != "the-mdblist-key" {
		t.Errorf("MDBList received key %q", gotKey)
	}
	if res.TMDB == nil || res.TMDB.Percent != 86 || res.Tomatometer == nil || res.Tomatometer.Percent != 84 || res.RTPath != "/tv/mobland" {
		t.Errorf("unexpected result %+v", res)
	}
}

func TestIMDbScoreIsCachedAndOlderRowsAreRefreshedOnce(t *testing.T) {
	h := newHarness(t)
	h.rt.ratings.IMDb = &mdblist.Score{Percent: 65, Votes: ip(150000)}

	// A row cached before the IMDb score was read, still within 72 hours.
	fetched := *h.clock
	if err := h.db.Create(&models.MediaRating{MediaType: models.MediaTypeTV, TMDBID: 247718, MDBListFetchedAt: &fetched}).Error; err != nil {
		t.Fatalf("seed: %v", err)
	}

	for i := 0; i < 2; i++ {
		got := h.get().IMDb
		if got == nil || got.Percent != 65 || got.Votes == nil || *got.Votes != 150000 {
			t.Fatalf("call %d: unexpected IMDb score %+v", i, got)
		}
	}
	if h.rt.calls != 1 {
		t.Fatalf("expected one MDBList call, got %d", h.rt.calls)
	}
}
