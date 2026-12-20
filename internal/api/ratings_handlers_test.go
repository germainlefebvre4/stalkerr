package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/config"
	"github.com/glefebvre/stalkeer/internal/external/mdblist"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/ratings"
	"gorm.io/gorm"
)

// --- DTO (5.1) --------------------------------------------------------------

func TestToItemRatingsResponse_OmitsUnknownFields(t *testing.T) {
	votes := 68
	tests := []struct {
		name string
		res  ratings.Result
		want string
	}{
		{
			name: "everything",
			res: ratings.Result{
				TMDB:             &ratings.Score{Percent: 86, Votes: &votes},
				Tomatometer:      &ratings.Score{Percent: 84, Votes: &votes},
				TomatometerFresh: true,
				Popcornmeter:     &ratings.Score{Percent: 76},
				RTPath:           "/tv/mobland",
				RTStatus:         ratings.StatusOK,
			},
			want: `{"tmdb":{"score":86,"votes":68},"rotten_tomatoes":{"tomatometer":{"score":84,"votes":68,"fresh":true},"popcornmeter":{"score":76},"url":"https://www.rottentomatoes.com/tv/mobland"},"rotten_tomatoes_status":"ok"}`,
		},
		{
			name: "tmdb only without key",
			res:  ratings.Result{TMDB: &ratings.Score{Percent: 86}, RTStatus: ratings.StatusNotConfigured},
			want: `{"tmdb":{"score":86},"rotten_tomatoes_status":"not_configured"}`,
		},
		{
			name: "nothing known",
			res:  ratings.Result{RTStatus: ratings.StatusUnavailable},
			want: `{"rotten_tomatoes_status":"unavailable"}`,
		},
		{
			name: "popcorn only, no link",
			res:  ratings.Result{Popcornmeter: &ratings.Score{Percent: 38}, RTStatus: ratings.StatusOK},
			want: `{"rotten_tomatoes":{"popcornmeter":{"score":38}},"rotten_tomatoes_status":"ok"}`,
		},
		{
			name: "rotten critics",
			res:  ratings.Result{Tomatometer: &ratings.Score{Percent: 45}, RTStatus: ratings.StatusOK},
			want: `{"rotten_tomatoes":{"tomatometer":{"score":45,"fresh":false}},"rotten_tomatoes_status":"ok"}`,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := json.Marshal(toItemRatingsResponse(tt.res))
			if err != nil {
				t.Fatal(err)
			}
			if string(got) != tt.want {
				t.Errorf("JSON mismatch\n got: %s\nwant: %s", got, tt.want)
			}
		})
	}
}

func TestToItemRatingsResponse_NeverBuildsLinkFromUnsafePath(t *testing.T) {
	for _, path := range []string{"https://evil.example/x", "//evil.example/x", "javascript:alert(1)", "tv/x", ""} {
		res := ratings.Result{Tomatometer: &ratings.Score{Percent: 84}, RTPath: path, RTStatus: ratings.StatusOK}
		out := toItemRatingsResponse(res)
		if out.RottenTomatoes == nil || out.RottenTomatoes.URL != "" {
			t.Errorf("path %q: url = %+v, want none", path, out.RottenTomatoes)
		}
		if out.RottenTomatoes.Tomatometer == nil {
			t.Errorf("path %q: the score must survive an unsafe link", path)
		}
	}
}

// --- handler (5.2 / 5.3) ----------------------------------------------------

type ratingsEnv struct {
	server       *Server
	db           *gorm.DB
	mdbCalls     *int32
	tmdbCalls    *int32
	mdbBody      *atomic.Value // string
	mdbStatus    *int32
	tmdbStatus   *int32
	receivedKeys chan string
}

// newRatingsEnv starts fake TMDB and MDBList upstreams and a server whose TMDB
// client points at the former. mdblistKey is the key in config ("" = none).
func newRatingsEnv(t *testing.T, mdblistKey string, withTMDB bool) *ratingsEnv {
	t.Helper()
	db := setupTestDB(t)
	config.SetConfig(&config.Config{MDBList: config.MDBListConfig{APIKey: mdblistKey}})

	env := &ratingsEnv{
		db:           db,
		mdbCalls:     new(int32),
		tmdbCalls:    new(int32),
		mdbBody:      new(atomic.Value),
		mdbStatus:    new(int32),
		tmdbStatus:   new(int32),
		receivedKeys: make(chan string, 16),
	}
	env.mdbBody.Store(`{"ratings":[{"source":"tomatoes","score":84,"votes":68,"url":"/tv/mobland"},{"source":"popcorn","score":76,"votes":1000}]}`)
	atomic.StoreInt32(env.mdbStatus, 200)
	atomic.StoreInt32(env.tmdbStatus, 200)

	mdb := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(env.mdbCalls, 1)
		select {
		case env.receivedKeys <- r.URL.Query().Get("apikey"):
		default:
		}
		if st := int(atomic.LoadInt32(env.mdbStatus)); st != 200 {
			w.WriteHeader(st)
			return
		}
		w.Write([]byte(env.mdbBody.Load().(string)))
	}))
	t.Cleanup(mdb.Close)
	origMDB := "https://api.mdblist.com"
	mdblist.SetBaseURL(mdb.URL)
	mdblist.ResetBackoff()
	t.Cleanup(func() { mdblist.SetBaseURL(origMDB); mdblist.ResetBackoff() })

	tm := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(env.tmdbCalls, 1)
		if st := int(atomic.LoadInt32(env.tmdbStatus)); st != 200 {
			w.WriteHeader(st)
			return
		}
		w.Write([]byte(`{"id":1,"vote_average":8.6,"vote_count":1386}`))
	}))
	t.Cleanup(tm.Close)
	tmdb.SetBaseURL(tm.URL)
	t.Cleanup(func() { tmdb.SetBaseURL("https://api.themoviedb.org/3") })

	env.server = NewServer()
	if withTMDB {
		env.server.tmdbClient = tmdb.NewClient(tmdb.Config{APIKey: "tmdb-key", Timeout: 5 * time.Second})
	} else {
		env.server.tmdbClient = nil
	}
	return env
}

func (e *ratingsEnv) seedMovieItem(t *testing.T, hash string, tmdbID int) uint {
	t.Helper()
	m := models.Movie{TMDBID: tmdbID, TMDBTitle: "Movie " + hash, TMDBYear: 2000}
	if err := e.db.Create(&m).Error; err != nil {
		t.Fatal(err)
	}
	pl := models.ProcessedLine{LineContent: hash, LineHash: hash, TvgName: "Movie " + hash, ContentType: "movies", MovieID: &m.ID, State: "processed", ProcessedAt: time.Now()}
	if err := e.db.Create(&pl).Error; err != nil {
		t.Fatal(err)
	}
	return pl.ID
}

func (e *ratingsEnv) seedEpisodeItem(t *testing.T, hash string, tmdbID, episode int) uint {
	t.Helper()
	season := 1
	ep := episode
	show := models.TVShow{TMDBID: tmdbID, TMDBTitle: "Show", TMDBYear: 2025, Season: &season, Episode: &ep}
	if err := e.db.Create(&show).Error; err != nil {
		t.Fatal(err)
	}
	pl := models.ProcessedLine{LineContent: hash, LineHash: hash, TvgName: "Show", ContentType: "tvshows", TVShowID: &show.ID, State: "processed", ProcessedAt: time.Now()}
	if err := e.db.Create(&pl).Error; err != nil {
		t.Fatal(err)
	}
	return pl.ID
}

func (e *ratingsEnv) get(t *testing.T, id interface{}) (int, ItemRatingsResponse, string) {
	t.Helper()
	req, _ := http.NewRequest("GET", fmt.Sprintf("/api/v1/items/%v/ratings", id), nil)
	w := httptest.NewRecorder()
	e.server.router.ServeHTTP(w, req)
	var body ItemRatingsResponse
	if w.Code == http.StatusOK {
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatalf("bad JSON: %v: %s", err, w.Body.String())
		}
	}
	return w.Code, body, w.Body.String()
}

func TestGetItemRatings_MatchedTVShow(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)

	code, body, raw := env.get(t, id)
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.TMDB == nil || body.TMDB.Score != 86 || *body.TMDB.Votes != 1386 {
		t.Errorf("tmdb = %+v", body.TMDB)
	}
	rt := body.RottenTomatoes
	if rt == nil || rt.Tomatometer == nil || rt.Tomatometer.Score != 84 || !rt.Tomatometer.Fresh || *rt.Tomatometer.Votes != 68 {
		t.Fatalf("tomatometer = %+v", rt)
	}
	if rt.Popcornmeter == nil || rt.Popcornmeter.Score != 76 || *rt.Popcornmeter.Votes != 1000 {
		t.Errorf("popcornmeter = %+v", rt.Popcornmeter)
	}
	if rt.URL != "https://www.rottentomatoes.com/tv/mobland" {
		t.Errorf("url = %q", rt.URL)
	}
	if body.RottenTomatoesStatus != "ok" {
		t.Errorf("status = %q", body.RottenTomatoesStatus)
	}
	if got := <-env.receivedKeys; got != "mdb-key" {
		t.Errorf("MDBList received key %q", got)
	}
	if strings.Contains(raw, "mdb-key") || strings.Contains(raw, "tmdb-key") {
		t.Errorf("response must never contain an API key: %s", raw)
	}
}

func TestGetItemRatings_MatchedMovie(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	id := env.seedMovieItem(t, "m1", 603)

	code, body, raw := env.get(t, id)
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.TMDB == nil || body.RottenTomatoes == nil || body.RottenTomatoes.Tomatometer == nil {
		t.Errorf("movie response must have the same shape: %s", raw)
	}
	var n int64
	env.db.Model(&models.MediaRating{}).Where("media_type = ? AND tmdb_id = ?", "movie", 603).Count(&n)
	if n != 1 {
		t.Errorf("expected a cache row keyed (movie, 603), got %d", n)
	}
}

func TestGetItemRatings_TwoEpisodesOfOneSeriesTriggerOneUpstreamCall(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	a := env.seedEpisodeItem(t, "ep1", 247718, 1)
	b := env.seedEpisodeItem(t, "ep2", 247718, 2)

	_, first, _ := env.get(t, a)
	_, second, _ := env.get(t, b)

	if *env.mdbCalls != 1 || *env.tmdbCalls != 1 {
		t.Errorf("upstream calls mdblist=%d tmdb=%d, want 1/1", *env.mdbCalls, *env.tmdbCalls)
	}
	f, _ := json.Marshal(first)
	s, _ := json.Marshal(second)
	if string(f) != string(s) {
		t.Errorf("both episodes must carry identical scores:\n%s\n%s", f, s)
	}
	var n int64
	env.db.Model(&models.MediaRating{}).Count(&n)
	if n != 1 {
		t.Errorf("one cache row per series expected, got %d", n)
	}
}

func TestGetItemRatings_UnmatchedItemIs404WithoutUpstreamCall(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	pl := models.ProcessedLine{LineContent: "x", LineHash: "unmatched", TvgName: "Nothing", ContentType: "uncategorized", State: "processed", ProcessedAt: time.Now()}
	env.db.Create(&pl)

	code, _, raw := env.get(t, pl.ID)
	if code != http.StatusNotFound {
		t.Fatalf("status %d, want 404: %s", code, raw)
	}
	if *env.mdbCalls != 0 || *env.tmdbCalls != 0 {
		t.Errorf("no upstream call expected, got mdblist=%d tmdb=%d", *env.mdbCalls, *env.tmdbCalls)
	}
}

func TestGetItemRatings_UnknownItemIs404WithoutUpstreamCall(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)

	code, _, _ := env.get(t, 99999)
	if code != http.StatusNotFound {
		t.Errorf("status %d, want 404", code)
	}
	if *env.mdbCalls != 0 || *env.tmdbCalls != 0 {
		t.Errorf("no upstream call expected, got mdblist=%d tmdb=%d", *env.mdbCalls, *env.tmdbCalls)
	}
}

func TestGetItemRatings_NoMDBListKey_ReturnsTMDBOnly(t *testing.T) {
	env := newRatingsEnv(t, "", true)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)

	code, body, raw := env.get(t, id)
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.TMDB == nil || body.TMDB.Score != 86 {
		t.Errorf("tmdb = %+v, want 86", body.TMDB)
	}
	if body.RottenTomatoes != nil || strings.Contains(raw, "rotten_tomatoes\"") {
		t.Errorf("RT must be omitted: %s", raw)
	}
	if body.RottenTomatoesStatus != "not_configured" {
		t.Errorf("status = %q, want not_configured", body.RottenTomatoesStatus)
	}
	if *env.mdbCalls != 0 {
		t.Errorf("MDBList must not be called without a key, got %d calls", *env.mdbCalls)
	}
}

func TestGetItemRatings_KeyChangedAtRuntimeAppliesWithoutRestart(t *testing.T) {
	env := newRatingsEnv(t, "", true)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)

	if _, body, _ := env.get(t, id); body.RottenTomatoes != nil {
		t.Fatal("no RT expected before a key is set")
	}

	// Same server instance: set the key through the settings API.
	req, _ := http.NewRequest("PUT", "/api/v1/settings/mdblist.api_key", strings.NewReader(`{"value":"runtime-key"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	env.server.router.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("PUT settings: %d %s", w.Code, w.Body.String())
	}

	_, body, _ := env.get(t, id)
	if body.RottenTomatoes == nil || body.RottenTomatoes.Tomatometer == nil {
		t.Fatalf("RT expected after the key was set: %+v", body)
	}
	if got := <-env.receivedKeys; got != "runtime-key" {
		t.Errorf("MDBList received %q, want runtime-key", got)
	}
}

func TestGetItemRatings_MDBListFailureWithoutCache(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	atomic.StoreInt32(env.mdbStatus, 500)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)

	code, body, raw := env.get(t, id)
	if code != http.StatusOK {
		t.Fatalf("an upstream failure must not fail the request: %d %s", code, raw)
	}
	if body.TMDB == nil || body.RottenTomatoes != nil {
		t.Errorf("want TMDB only, got %s", raw)
	}
	if body.RottenTomatoesStatus != "unavailable" {
		t.Errorf("status = %q, want unavailable", body.RottenTomatoesStatus)
	}
	var cached models.MediaRating
	env.db.First(&cached)
	if cached.MDBListFetchedAt != nil {
		t.Error("a failure must not be cached as 'no data'")
	}
}

func TestGetItemRatings_MDBListFailureWithCache(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)
	env.get(t, id) // warm the cache

	// Age the cache past the 72h freshness but within 7 days, then fail upstream.
	old := time.Now().Add(-5 * 24 * time.Hour)
	env.db.Model(&models.MediaRating{}).Where("1 = 1").Updates(map[string]interface{}{"mdblist_fetched_at": old, "tmdb_fetched_at": old})
	atomic.StoreInt32(env.mdbStatus, 503)

	code, body, raw := env.get(t, id)
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.RottenTomatoes == nil || body.RottenTomatoes.Tomatometer == nil || body.RottenTomatoes.Tomatometer.Score != 84 {
		t.Errorf("cached RT scores expected: %s", raw)
	}
	if body.TMDB == nil {
		t.Errorf("TMDB expected (refresh succeeded): %s", raw)
	}

	// Beyond 7 days the cached RT values must never be served.
	older := time.Now().Add(-8 * 24 * time.Hour)
	env.db.Model(&models.MediaRating{}).Where("1 = 1").Update("mdblist_fetched_at", older)
	_, body, raw = env.get(t, id)
	if body.RottenTomatoes != nil {
		t.Errorf("RT older than 7 days must not be served: %s", raw)
	}
}

func TestGetItemRatings_TMDBDisabled(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", false)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)

	code, body, raw := env.get(t, id)
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.TMDB != nil {
		t.Errorf("TMDB score must be omitted when TMDB is disabled: %s", raw)
	}
	if body.RottenTomatoes == nil || body.RottenTomatoes.Tomatometer == nil {
		t.Errorf("RT must still be returned: %s", raw)
	}
	if *env.tmdbCalls != 0 {
		t.Errorf("TMDB called %d times while disabled", *env.tmdbCalls)
	}
}

func TestGetItemRatings_TMDBFailureKeepsRT(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	atomic.StoreInt32(env.tmdbStatus, 500)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)

	code, body, raw := env.get(t, id)
	if code != http.StatusOK {
		t.Fatalf("status %d: %s", code, raw)
	}
	if body.TMDB != nil || body.RottenTomatoes == nil {
		t.Errorf("want RT only, got %s", raw)
	}
}

func TestGetItemRatings_NullRatingSourceIsOmitted(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	env.mdbBody.Store(`{"ratings":[{"source":"tomatoes","score":84,"votes":68,"url":"/tv/mobland"},{"source":"popcorn","value":null,"score":null,"votes":null,"url":null}]}`)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)

	_, body, raw := env.get(t, id)
	if body.RottenTomatoes == nil || body.RottenTomatoes.Popcornmeter != nil || body.RottenTomatoes.Tomatometer == nil {
		t.Errorf("popcorn must be omitted while the tomatometer stays: %s", raw)
	}
}

func TestGetItemRatings_UnsafeRTPathDropsLinkOnly(t *testing.T) {
	env := newRatingsEnv(t, "mdb-key", true)
	env.mdbBody.Store(`{"ratings":[{"source":"tomatoes","score":84,"url":"//evil.example/tv/x"}]}`)
	id := env.seedEpisodeItem(t, "ep1", 247718, 1)

	_, body, raw := env.get(t, id)
	if body.RottenTomatoes == nil || body.RottenTomatoes.URL != "" || body.RottenTomatoes.Tomatometer == nil {
		t.Errorf("score kept, link dropped expected: %s", raw)
	}
	if strings.Contains(raw, "evil.example") {
		t.Errorf("upstream host must never appear in the response: %s", raw)
	}
}
