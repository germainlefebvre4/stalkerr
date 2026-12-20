package processor

import (
	"context"

	"github.com/glefebvre/stalkeer/internal/ratings"
	"github.com/glefebvre/stalkeer/internal/settings"
)

// backfillRatings runs the bounded TMDB ratings backfill and logs one summary
// line. It must only be called when TMDB is usable (not skipped, client
// present). It never fails the run: errors are logged and swallowed.
func (p *Processor) backfillRatings() {
	cfg := settings.Effective().TMDB
	svc := ratings.NewService(func() ratings.TMDBSource { return p.tmdbClient })

	stats, err := svc.BackfillTMDB(context.Background(), ratings.BackfillConfig{
		MaxTitles: cfg.RatingsBackfillMaxTitles,
		Budget:    cfg.RatingsBackfillBudget,
	})
	if err != nil {
		p.logger.WithFields(map[string]interface{}{
			"error": err,
		}).Warn("TMDB ratings backfill failed")
		return
	}

	p.logger.WithFields(map[string]interface{}{
		"selected":    stats.Selected,
		"scored":      stats.Scored,
		"no_data":     stats.NoData,
		"failed":      stats.Failed,
		"remaining":   stats.Remaining,
		"stop_reason": stats.StopReason,
	}).Info("TMDB ratings backfill finished")
}
