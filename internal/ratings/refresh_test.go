package ratings

import (
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/models"
)

// forbidMDBList makes any read of the MDBList key or construction of an
// MDBList client fail the test.
func forbidMDBList(t *testing.T, h *harness) {
	t.Helper()
	h.svc.apiKey = func() string {
		t.Error("RefreshTMDB must not read the MDBList key")
		return ""
	}
	h.svc.newRT = func(string) RTSource {
		t.Error("RefreshTMDB must not build an MDBList client")
		return h.rt
	}
}

//nolint:gocyclo // one scenario, kept linear for readability
func TestRefreshTMDB_LeavesRottenTomatoesUntouched(t *testing.T) {
	h := newHarness(t)

	// A first lookup fills both sources, then the TMDB part ages out.
	h.get()
	before := h.row(t)
	if before.MDBListFetchedAt == nil || before.RTCriticsScore == nil {
		t.Fatalf("setup: expected cached Rotten Tomatoes values, got %+v", before)
	}
	rtCalls := h.rt.calls
	h.advance(5 * 24 * time.Hour)
	h.tmdb.average, h.tmdb.votes = 7.0, 500
	forbidMDBList(t, h)

	score, err := h.svc.RefreshTMDB(models.MediaTypeTV, 247718)
	if err != nil {
		t.Fatalf("RefreshTMDB: %v", err)
	}
	if score == nil || score.Percent != 70 || score.Votes == nil || *score.Votes != 500 {
		t.Fatalf("score = %+v, want 70%% on 500 votes", score)
	}

	after := h.row(t)
	if after.TMDBScore == nil || *after.TMDBScore != 70 {
		t.Errorf("stored TMDB score = %v, want 70", after.TMDBScore)
	}
	if after.TMDBFetchedAt == nil || !after.TMDBFetchedAt.After(*before.TMDBFetchedAt) {
		t.Errorf("TMDB fetch time not advanced: before %v, after %v", before.TMDBFetchedAt, after.TMDBFetchedAt)
	}
	if after.RTCriticsScore == nil || *after.RTCriticsScore != *before.RTCriticsScore ||
		after.RTAudienceScore == nil || *after.RTAudienceScore != *before.RTAudienceScore ||
		after.RTPath != before.RTPath {
		t.Errorf("Rotten Tomatoes values changed: before %+v, after %+v", before, after)
	}
	if after.MDBListFetchedAt == nil || !after.MDBListFetchedAt.Equal(*before.MDBListFetchedAt) {
		t.Errorf("mdblist_fetched_at changed: before %v, after %v", before.MDBListFetchedAt, after.MDBListFetchedAt)
	}
	if h.rt.calls != rtCalls {
		t.Errorf("MDBList was called %d more time(s)", h.rt.calls-rtCalls)
	}
}

func TestRefreshTMDB_WorksWithoutMDBListKey(t *testing.T) {
	h := newHarness(t)
	*h.key = ""
	forbidMDBList(t, h)

	score, err := h.svc.RefreshTMDB(models.MediaTypeTV, 247718)
	if err != nil {
		t.Fatalf("RefreshTMDB: %v", err)
	}
	if score == nil || score.Percent != 86 {
		t.Fatalf("score = %+v, want 86%%", score)
	}
	row := h.row(t)
	if row.TMDBFetchedAt == nil || row.MDBListFetchedAt != nil || row.RTCriticsScore != nil {
		t.Errorf("only the TMDB part should be stored, got %+v", row)
	}
	if h.rt.calls != 0 {
		t.Errorf("MDBList calls = %d, want 0", h.rt.calls)
	}
}

func TestRefreshTMDB_ZeroVotesStoresNoDataWithFetchTime(t *testing.T) {
	h := newHarness(t)
	h.tmdb.average, h.tmdb.votes = 0, 0

	score, err := h.svc.RefreshTMDB(models.MediaTypeTV, 247718)
	if err != nil {
		t.Fatalf("RefreshTMDB: %v", err)
	}
	if score != nil {
		t.Errorf("score = %+v, want nil for zero votes", score)
	}
	row := h.row(t)
	if row.TMDBScore != nil || row.TMDBVotes != nil {
		t.Errorf("a score was stored for zero votes: %+v", row)
	}
	if row.TMDBFetchedAt == nil {
		t.Error("the \"no data\" outcome must carry a fetch time")
	}
}

func TestRefreshTMDB_FailureStoresNothing(t *testing.T) {
	h := newHarness(t)
	h.tmdb.err = errors.New("boom")

	score, err := h.svc.RefreshTMDB(models.MediaTypeTV, 247718)
	if err == nil || score != nil {
		t.Fatalf("got (%+v, %v), want an error", score, err)
	}
	if n := h.rowCount(t); n != 0 {
		t.Errorf("rows stored after a failed lookup = %d, want 0", n)
	}
}

func TestRefreshTMDB_UnavailableWithoutSource(t *testing.T) {
	h := newHarness(t)
	h.svc.tmdbSource = func() TMDBSource { return nil }

	if _, err := h.svc.RefreshTMDB(models.MediaTypeTV, 247718); !errors.Is(err, ErrTMDBUnavailable) {
		t.Fatalf("err = %v, want ErrTMDBUnavailable", err)
	}
}

func TestRefreshTMDB_PropagatesRateLimitSentinel(t *testing.T) {
	h := newHarness(t)
	h.tmdb.err = fmt.Errorf("details: %w", tmdb.ErrRateLimited)

	if _, err := h.svc.RefreshTMDB(models.MediaTypeMovie, 603); !errors.Is(err, tmdb.ErrRateLimited) {
		t.Fatalf("err = %v, want it to wrap the sentinel", err)
	}
}

func TestGet_WithinFreshnessOfARefreshMakesNoTMDBCall(t *testing.T) {
	h := newHarness(t)
	*h.key = ""

	if _, err := h.svc.RefreshTMDB(models.MediaTypeTV, 247718); err != nil {
		t.Fatalf("RefreshTMDB: %v", err)
	}
	if h.tmdb.calls != 1 {
		t.Fatalf("setup: TMDB calls = %d, want 1", h.tmdb.calls)
	}

	h.advance(71 * time.Hour)
	res := h.get()
	if res.TMDB == nil || res.TMDB.Percent != 86 {
		t.Fatalf("TMDB = %+v, want the stored 86%%", res.TMDB)
	}
	if h.tmdb.calls != 1 {
		t.Errorf("lazy Get made a TMDB call: total %d, want 1", h.tmdb.calls)
	}
}
