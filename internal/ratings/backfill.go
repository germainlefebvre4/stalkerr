package ratings

import (
	"context"
	"errors"
	"time"

	"github.com/glefebvre/stalkeer/internal/circuitbreaker"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/logger"
)

// BackfillConfig bounds one run of the TMDB ratings backfill. The step ends at
// whichever bound is reached first.
type BackfillConfig struct {
	// MaxTitles is the maximum number of titles looked up (<= 0: nothing to do).
	MaxTitles int
	// Budget is the maximum duration of the step (<= 0: no time bound).
	Budget time.Duration
}

// BackfillStats summarises a run for the log line.
type BackfillStats struct {
	// Selected is the number of titles chosen for this run (at most MaxTitles).
	Selected int
	// Scored is how many got a stored score; NoData how many were stored as
	// "no data" (TMDB had no votes); Failed how many lookups failed and were
	// left for a later run.
	Scored, NoData, Failed int
	// Remaining is the number of qualifying titles still without a fresh
	// stored result after this run.
	Remaining int
	// StopReason says why the step ended: "done", "max_titles", "budget",
	// "rate_limited", "unavailable" or "canceled".
	StopReason string
}

// Attempted is the number of lookups sent (or tried) by the run.
func (s BackfillStats) Attempted() int { return s.Scored + s.NoData + s.Failed }

// BackfillTMDB pre-fetches the TMDB score of candidate titles and stores it in
// the ratings cache, so the suggestions can be ranked from stored data. It
// calls TMDB only (never MDBList), one lookup per title, strictly in sequence
// through the service's TMDB source (so the client's rate limiter, cache,
// retries and circuit breaker apply), and stores each result as soon as it
// arrives. A failed title is skipped and retried by a later run; a rate limit
// or an open circuit ends the step. It returns an error only when the
// selection itself cannot be read.
func (s *Service) BackfillTMDB(ctx context.Context, cfg BackfillConfig) (BackfillStats, error) {
	db := database.Get()
	if db == nil {
		return BackfillStats{StopReason: "unavailable"}, errors.New("ratings: database not initialised")
	}

	titles, total, err := BackfillSelection(db, s.now(), cfg.MaxTitles)
	if err != nil {
		return BackfillStats{}, err
	}
	stats := runBackfill(ctx, titles, s.RefreshTMDB, s.now, cfg)
	stats.Remaining = int(total) - stats.Scored - stats.NoData
	if stats.StopReason == "done" && int(total) > len(titles) {
		// The selection itself was truncated at the per-run cap.
		stats.StopReason = "max_titles"
	}
	return stats, nil
}

// runBackfill walks titles in order, calling refresh for each, until a bound or
// a terminal error is hit. now is injectable so the budget can be tested.
func runBackfill(
	ctx context.Context,
	titles []Candidate,
	refresh func(mediaType string, tmdbID int) (*Score, error),
	now func() time.Time,
	cfg BackfillConfig,
) BackfillStats {
	stats := BackfillStats{Selected: len(titles), StopReason: "done"}
	start := now()

	for _, t := range titles {
		if err := ctx.Err(); err != nil {
			stats.StopReason = "canceled"
			return stats
		}
		if cfg.MaxTitles > 0 && stats.Attempted() >= cfg.MaxTitles {
			stats.StopReason = "max_titles"
			return stats
		}
		if cfg.Budget > 0 && now().Sub(start) >= cfg.Budget {
			stats.StopReason = "budget"
			return stats
		}

		score, err := refresh(t.MediaType, t.TMDBID)
		switch {
		case err == nil && score != nil:
			stats.Scored++
		case err == nil:
			stats.NoData++
		case endsStep(err):
			stats.Failed++
			if errors.Is(err, ErrTMDBUnavailable) {
				stats.StopReason = "unavailable"
			} else {
				stats.StopReason = "rate_limited"
			}
			return stats
		default:
			stats.Failed++
			logger.AppLogger().WithFields(map[string]interface{}{
				"media_type": t.MediaType, "tmdb_id": t.TMDBID, "error": err.Error(),
			}).Warn("ratings backfill: TMDB lookup failed, title left for a later run")
		}
	}
	return stats
}

// endsStep reports whether an error means TMDB cannot serve more requests this
// run (rate limited, or the client's circuit breaker is not sending).
func endsStep(err error) bool {
	return errors.Is(err, tmdb.ErrRateLimited) ||
		errors.Is(err, circuitbreaker.ErrOpenState) ||
		errors.Is(err, circuitbreaker.ErrTooManyRequests) ||
		errors.Is(err, ErrTMDBUnavailable)
}
