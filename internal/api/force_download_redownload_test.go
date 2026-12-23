package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/downloader"
	"github.com/glefebvre/stalkeer/internal/models"
	"gorm.io/gorm"
)

// seedDownloadedEpisode creates a downloaded S05E14 occurrence, with or without
// the completed DownloadInfo of its first transfer.
func seedDownloadedEpisode(t *testing.T, db *gorm.DB, withRecord bool) models.ProcessedLine {
	t.Helper()
	tvdbID, season, episode := 81189, 5, 14
	show := models.TVShow{TMDBID: 1396, TVDBID: &tvdbID, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: &season, Episode: &episode}
	if err := db.Create(&show).Error; err != nil {
		t.Fatalf("create show: %v", err)
	}
	downloadedAt := time.Now()
	line := models.ProcessedLine{
		LineContent:  "bb",
		LineHash:     "hash-bb",
		LineURL:      strPtr2("http://example.com/bb"),
		TvgName:      "Breaking Bad S05E14",
		ContentType:  models.ContentTypeTVShows,
		TVShowID:     &show.ID,
		State:        models.StateDownloaded,
		DownloadedAt: &downloadedAt,
		ProcessedAt:  time.Now(),
	}
	if withRecord {
		path := "/tv/Breaking Bad/old.mkv"
		size := int64(100)
		dl := models.DownloadInfo{
			URL:             "http://example.com/bb",
			Status:          string(models.DownloadStatusCompleted),
			DownloadPath:    &path,
			FileSize:        &size,
			BytesDownloaded: &size,
			TotalBytes:      &size,
			CompletedAt:     &downloadedAt,
			RetryCount:      2,
			CreatedAt:       time.Now(),
			UpdatedAt:       time.Now(),
		}
		if err := db.Create(&dl).Error; err != nil {
			t.Fatalf("create download: %v", err)
		}
		line.DownloadInfoID = &dl.ID
	}
	if err := db.Create(&line).Error; err != nil {
		t.Fatalf("create line: %v", err)
	}
	return line
}

func newSonarrEpisodeServer(t *testing.T, hasFile bool) *httptest.Server {
	t.Helper()
	seriesPath := t.TempDir()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/api/v3/series" {
			json.NewEncoder(w).Encode([]map[string]interface{}{
				{"id": 7, "title": "Breaking Bad", "year": 2008, "tvdbId": 81189, "path": seriesPath, "monitored": true},
			})
			return
		}
		json.NewEncoder(w).Encode([]map[string]interface{}{
			{"id": 70, "seriesId": 7, "seasonNumber": 5, "episodeNumber": 14, "monitored": true, "hasFile": hasFile},
		})
	}))
	t.Cleanup(srv.Close)
	return srv
}

func TestForceDownloadItem_RedownloadsWhenSonarrHasNoFile(t *testing.T) {
	for name, withRecord := range map[string]bool{"with completed record": true, "without record": false} {
		t.Run(name, func(t *testing.T) {
			db := setupTestDB(t)
			sonarr := newSonarrEpisodeServer(t, false)
			newForceDownloadTestConfig(t, "", sonarr.URL)
			server := NewServer()
			line := seedDownloadedEpisode(t, db, withRecord)

			w := postForce(server, line.ID)
			if w.Code != http.StatusAccepted {
				t.Fatalf("expected 202, got %d: %s", w.Code, w.Body.String())
			}

			var lineAfter models.ProcessedLine
			db.First(&lineAfter, line.ID)
			if lineAfter.State != models.StateProcessed || lineAfter.DownloadedAt != nil {
				t.Errorf("expected processed with no download date, got %q %v", lineAfter.State, lineAfter.DownloadedAt)
			}
			if lineAfter.DownloadInfoID == nil {
				t.Fatal("expected a download record")
			}
			var dl models.DownloadInfo
			db.First(&dl, *lineAfter.DownloadInfoID)
			if dl.Status != string(models.DownloadStatusPending) || !dl.IsForced || dl.RetryCount != 0 {
				t.Errorf("expected a fresh forced pending record, got %+v", dl)
			}
			if dl.CompletedAt != nil || dl.FileSize != nil || dl.TotalBytes != nil {
				t.Errorf("expected the finished transfer to be cleared, got %+v", dl)
			}

			incomplete, err := downloader.NewStateManager(downloader.DefaultStateManagerConfig()).
				GetIncompleteDownloads(context.Background(), 5, 0)
			if err != nil || len(incomplete) != 1 {
				t.Errorf("expected the next run to pick it up, got %d (%v)", len(incomplete), err)
			}
		})
	}
}

func TestForceDownloadItem_RefusesDownloadedEpisodeSonarrStillHas(t *testing.T) {
	db := setupTestDB(t)
	sonarr := newSonarrEpisodeServer(t, true)
	newForceDownloadTestConfig(t, "", sonarr.URL)
	server := NewServer()
	line := seedDownloadedEpisode(t, db, true)

	w := postForce(server, line.ID)
	if w.Code != http.StatusConflict {
		t.Fatalf("expected 409, got %d: %s", w.Code, w.Body.String())
	}
	var lineAfter models.ProcessedLine
	db.First(&lineAfter, line.ID)
	if lineAfter.State != models.StateDownloaded {
		t.Errorf("expected line still downloaded, got %q", lineAfter.State)
	}
}

func TestForceDownloadItem_DownloadedAndSonarrUnreachableChangesNothing(t *testing.T) {
	db := setupTestDB(t)
	newForceDownloadTestConfig(t, "", "http://127.0.0.1:1")
	server := NewServer()
	line := seedDownloadedEpisode(t, db, true)

	w := postForce(server, line.ID)
	if w.Code != http.StatusBadGateway {
		t.Fatalf("expected 502, got %d: %s", w.Code, w.Body.String())
	}
	var lineAfter models.ProcessedLine
	db.First(&lineAfter, line.ID)
	if lineAfter.State != models.StateDownloaded || lineAfter.DownloadedAt == nil {
		t.Errorf("expected line untouched, got %q %v", lineAfter.State, lineAfter.DownloadedAt)
	}
}
