package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/models"
	"gorm.io/gorm"
)

type typedGroupedResponse struct {
	Data       []ItemGroupResponse `json:"data"`
	Total      int64               `json:"total"`
	Limit      int                 `json:"limit"`
	Offset     int                 `json:"offset"`
	TotalPages int                 `json:"total_pages"`
}

func listItemGroupsRequest(t *testing.T, server *Server, query string) typedGroupedResponse {
	t.Helper()
	req, _ := http.NewRequest("GET", "/api/v1/items/grouped"+query, nil)
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected status 200 for query %q, got %d: %s", query, w.Code, w.Body.String())
	}

	var resp typedGroupedResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to unmarshal: %v", err)
	}
	return resp
}

func TestListItemGroups_MovieAggregation(t *testing.T) {
	db := setupTestDB(t)

	movie := models.Movie{TMDBID: 111, TMDBTitle: "The Matrix", TMDBYear: 1999}
	db.Create(&movie)

	base := time.Now()
	lines := []models.ProcessedLine{
		{LineContent: "l1", LineHash: "h1", TvgName: "Matrix 1", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, CreatedAt: base, UpdatedAt: base},
		{LineContent: "l2", LineHash: "h2", TvgName: "Matrix 2", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, CreatedAt: base.Add(time.Hour), UpdatedAt: base},
		{LineContent: "l3", LineHash: "h3", TvgName: "Matrix 3", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, CreatedAt: base.Add(2 * time.Hour), UpdatedAt: base},
	}
	for i := range lines {
		if err := db.Create(&lines[i]).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "")

	if resp.Total != 1 || len(resp.Data) != 1 {
		t.Fatalf("expected a single movie group, got total=%d data=%+v", resp.Total, resp.Data)
	}
	group := resp.Data[0]
	if group.Type != "movie" || group.MovieID == nil || *group.MovieID != movie.ID {
		t.Fatalf("expected movie group for movie id %d, got %+v", movie.ID, group)
	}
	if group.Title == nil || *group.Title != "The Matrix" {
		t.Errorf("expected title 'The Matrix', got %+v", group.Title)
	}
	expectedLatest := base.Add(2 * time.Hour).Format("2006-01-02T15:04:05Z07:00")
	if group.LatestActivity[:19] != expectedLatest[:19] {
		t.Errorf("expected latest_activity ~%s, got %s", expectedLatest, group.LatestActivity)
	}
}

func TestListItemGroups_TVShowAggregation(t *testing.T) {
	db := setupTestDB(t)

	// Three TVShow rows for the same show (shared tmdb_id), across seasons/episodes.
	ep1 := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(1), Episode: intPtr(1)}
	db.Create(&ep1)
	ep2 := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(3), Episode: intPtr(5)}
	db.Create(&ep2)
	ep3 := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(5), Episode: intPtr(16)}
	db.Create(&ep3)

	base := time.Now()
	lines := []models.ProcessedLine{
		{LineContent: "l1", LineHash: "h1", TvgName: "BB S01E01", GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &ep1.ID, CreatedAt: base, UpdatedAt: base},
		{LineContent: "l2", LineHash: "h2", TvgName: "BB S03E05", GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &ep2.ID, CreatedAt: base.Add(time.Hour), UpdatedAt: base},
		{LineContent: "l3", LineHash: "h3", TvgName: "BB S05E16", GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &ep3.ID, CreatedAt: base.Add(2 * time.Hour), UpdatedAt: base},
	}
	for i := range lines {
		if err := db.Create(&lines[i]).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "")

	if resp.Total != 1 || len(resp.Data) != 1 {
		t.Fatalf("expected a single tvshow group, got total=%d data=%+v", resp.Total, resp.Data)
	}
	group := resp.Data[0]
	if group.Type != "tvshow" || group.TMDBID == nil || *group.TMDBID != 222 {
		t.Fatalf("expected tvshow group for tmdb_id 222, got %+v", group)
	}
	if group.SeasonStart == nil || *group.SeasonStart != 1 {
		t.Errorf("expected season_start=1, got %+v", group.SeasonStart)
	}
	if group.SeasonEnd == nil || *group.SeasonEnd != 5 {
		t.Errorf("expected season_end=5, got %+v", group.SeasonEnd)
	}
}

func TestListItemGroups_SeasonRangeScopedToLatestRun(t *testing.T) {
	db := setupTestDB(t)

	olderRun := models.ProcessingLog{Status: "completed"}
	db.Create(&olderRun)
	newerRun := models.ProcessingLog{Status: "completed"}
	db.Create(&newerRun)

	base := time.Now()

	// Seasons 1-12 ingested by the older run.
	for season := 1; season <= 12; season++ {
		ep := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(season), Episode: intPtr(1)}
		if err := db.Create(&ep).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
		line := models.ProcessedLine{
			LineContent: fmt.Sprintf("old-s%d", season), LineHash: fmt.Sprintf("hold%d", season), TvgName: fmt.Sprintf("BB S%d", season),
			GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &ep.ID, ProcessingLogID: &olderRun.ID,
			CreatedAt: base.Add(time.Duration(season) * time.Minute), UpdatedAt: base,
		}
		if err := db.Create(&line).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	// Seasons 13-14 ingested by the newer run.
	for _, season := range []int{13, 14} {
		ep := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(season), Episode: intPtr(1)}
		if err := db.Create(&ep).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
		line := models.ProcessedLine{
			LineContent: fmt.Sprintf("new-s%d", season), LineHash: fmt.Sprintf("hnew%d", season), TvgName: fmt.Sprintf("BB S%d", season),
			GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &ep.ID, ProcessingLogID: &newerRun.ID,
			CreatedAt: base.Add(time.Duration(20+season) * time.Minute), UpdatedAt: base,
		}
		if err := db.Create(&line).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "")

	if resp.Total != 1 || len(resp.Data) != 1 {
		t.Fatalf("expected a single tvshow group, got total=%d data=%+v", resp.Total, resp.Data)
	}
	group := resp.Data[0]
	if group.SeasonStart == nil || *group.SeasonStart != 13 {
		t.Errorf("expected season_start=13 (scoped to the latest run), got %+v", group.SeasonStart)
	}
	if group.SeasonEnd == nil || *group.SeasonEnd != 14 {
		t.Errorf("expected season_end=14 (scoped to the latest run), got %+v", group.SeasonEnd)
	}
}

func TestListItemGroups_SeasonRangeFallsBackToFullHistoryWithoutRunAttribution(t *testing.T) {
	db := setupTestDB(t)

	base := time.Now()
	seasons := []int{1, 3, 5}
	for i, season := range seasons {
		ep := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(season), Episode: intPtr(1)}
		if err := db.Create(&ep).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
		line := models.ProcessedLine{
			LineContent: fmt.Sprintf("l%d", i), LineHash: fmt.Sprintf("h%d", i), TvgName: fmt.Sprintf("BB S%d", season),
			GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &ep.ID, ProcessingLogID: nil,
			CreatedAt: base.Add(time.Duration(i) * time.Minute), UpdatedAt: base,
		}
		if err := db.Create(&line).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "")

	if resp.Total != 1 || len(resp.Data) != 1 {
		t.Fatalf("expected a single tvshow group, got total=%d data=%+v", resp.Total, resp.Data)
	}
	group := resp.Data[0]
	if group.SeasonStart == nil || *group.SeasonStart != 1 {
		t.Errorf("expected season_start=1 (full history fallback), got %+v", group.SeasonStart)
	}
	if group.SeasonEnd == nil || *group.SeasonEnd != 5 {
		t.Errorf("expected season_end=5 (full history fallback), got %+v", group.SeasonEnd)
	}
	if group.LatestProcessingLogID != nil {
		t.Fatalf("expected latest_processing_log_id to be absent, got %v", *group.LatestProcessingLogID)
	}
}

func TestListItemGroups_UnmatchedPseudoGroups(t *testing.T) {
	db := setupTestDB(t)

	movie := models.Movie{TMDBID: 111, TMDBTitle: "The Matrix", TMDBYear: 1999}
	db.Create(&movie)

	base := time.Now()
	lines := []models.ProcessedLine{
		// Matched movie: should not affect the unmatched pseudo-group.
		{LineContent: "l1", LineHash: "h1", TvgName: "Matrix", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, CreatedAt: base, UpdatedAt: base},
		// Unmatched movies.
		{LineContent: "l2", LineHash: "h2", TvgName: "Unknown Movie 1", GroupTitle: "g", ContentType: "movies", State: "processed", CreatedAt: base.Add(time.Hour), UpdatedAt: base},
		{LineContent: "l3", LineHash: "h3", TvgName: "Unknown Movie 2", GroupTitle: "g", ContentType: "movies", State: "processed", CreatedAt: base.Add(2 * time.Hour), UpdatedAt: base},
	}
	for i := range lines {
		if err := db.Create(&lines[i]).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "")

	// One movie group + one unmatched_movies pseudo-group; no unmatched_tvshows
	// pseudo-group since there are zero unmatched tvshows items.
	if resp.Total != 2 {
		t.Fatalf("expected 2 groups (movie + unmatched_movies), got total=%d data=%+v", resp.Total, resp.Data)
	}
	var sawMovie, sawUnmatchedMovies, sawUnmatchedTVShows bool
	for _, g := range resp.Data {
		switch g.Type {
		case "movie":
			sawMovie = true
		case "unmatched_movies":
			sawUnmatchedMovies = true
		case "unmatched_tvshows":
			sawUnmatchedTVShows = true
		}
	}
	if !sawMovie {
		t.Error("expected a movie group to be present")
	}
	if !sawUnmatchedMovies {
		t.Error("expected an unmatched_movies pseudo-group to be present")
	}
	if sawUnmatchedTVShows {
		t.Error("expected no unmatched_tvshows pseudo-group when there are zero unmatched tvshows items")
	}
}

func TestListItemGroups_PaginationCountsDistinctGroups(t *testing.T) {
	db := setupTestDB(t)

	tvshow := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008}
	db.Create(&tvshow)

	base := time.Now()
	// 100 episodes belonging to the same show should count as exactly 1 group.
	for i := 0; i < 100; i++ {
		ep := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(1), Episode: intPtr(i + 1)}
		if err := db.Create(&ep).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
		line := models.ProcessedLine{
			LineContent: fmt.Sprintf("l%d", i), LineHash: fmt.Sprintf("h%d", i), TvgName: fmt.Sprintf("BB E%d", i),
			GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &ep.ID,
			CreatedAt: base.Add(time.Duration(i) * time.Minute), UpdatedAt: base,
		}
		if err := db.Create(&line).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "?limit=10&offset=0")

	if resp.Total != 1 {
		t.Fatalf("expected total=1 distinct group for a 100-episode show, got %d", resp.Total)
	}
	if len(resp.Data) != 1 {
		t.Fatalf("expected 1 group unit toward limit, got %d entries", len(resp.Data))
	}
	if resp.TotalPages != 1 {
		t.Errorf("expected total_pages=1, got %d", resp.TotalPages)
	}
}

func TestListItemGroups_EndToEndFiltersAndExclusions(t *testing.T) {
	db := setupTestDB(t)

	movie := models.Movie{TMDBID: 111, TMDBTitle: "The Matrix", TMDBYear: 1999}
	db.Create(&movie)

	// A show with episodes across 3 seasons, only some of which are "downloaded".
	epS1 := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(1), Episode: intPtr(1)}
	db.Create(&epS1)
	epS2 := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(2), Episode: intPtr(1)}
	db.Create(&epS2)
	epS3 := models.TVShow{TMDBID: 222, TMDBTitle: "Breaking Bad", TMDBYear: 2008, Season: intPtr(3), Episode: intPtr(1)}
	db.Create(&epS3)

	base := time.Now()
	channel := models.Channel{Name: "News 24", GroupTitle: "g"}
	db.Create(&channel)

	lines := []models.ProcessedLine{
		{LineContent: "movie-1", LineHash: "hm1", TvgName: "Matrix", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, CreatedAt: base, UpdatedAt: base},
		{LineContent: "unmatched-movie", LineHash: "hum1", TvgName: "Unknown", GroupTitle: "g", ContentType: "movies", State: "processed", CreatedAt: base.Add(time.Minute), UpdatedAt: base},
		{LineContent: "bb-s1", LineHash: "hbb1", TvgName: "BB S01", GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &epS1.ID, CreatedAt: base.Add(2 * time.Minute), UpdatedAt: base},
		{LineContent: "bb-s2", LineHash: "hbb2", TvgName: "BB S02", GroupTitle: "g", ContentType: "tvshows", State: "downloaded", TVShowID: &epS2.ID, CreatedAt: base.Add(3 * time.Minute), UpdatedAt: base},
		{LineContent: "bb-s3", LineHash: "hbb3", TvgName: "BB S03", GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &epS3.ID, CreatedAt: base.Add(4 * time.Minute), UpdatedAt: base},
		{LineContent: "channel-1", LineHash: "hc1", TvgName: "News", GroupTitle: "g", ContentType: "channels", State: "processed", ChannelID: &channel.ID, CreatedAt: base.Add(5 * time.Minute), UpdatedAt: base},
	}
	for i := range lines {
		if err := db.Create(&lines[i]).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()

	// Mixed movies+shows+unmatched, no filter: channel must never appear.
	respAll := listItemGroupsRequest(t, server, "")
	for _, g := range respAll.Data {
		if g.Type != "movie" && g.Type != "tvshow" && g.Type != "unmatched_movies" && g.Type != "unmatched_tvshows" {
			t.Errorf("unexpected group type %q in unfiltered response", g.Type)
		}
	}
	if respAll.Total != 3 {
		t.Fatalf("expected 3 groups (movie, unmatched_movies, tvshow), got %d: %+v", respAll.Total, respAll.Data)
	}

	// state=downloaded empties the show down to its season-2 episode only: the
	// season range must reflect only the matching episode.
	respDownloaded := listItemGroupsRequest(t, server, "?state=downloaded")
	if respDownloaded.Total != 1 {
		t.Fatalf("expected 1 group for state=downloaded, got %d: %+v", respDownloaded.Total, respDownloaded.Data)
	}
	showGroup := respDownloaded.Data[0]
	if showGroup.Type != "tvshow" {
		t.Fatalf("expected the downloaded group to be the tvshow, got %+v", showGroup)
	}
	if showGroup.SeasonStart == nil || *showGroup.SeasonStart != 2 || showGroup.SeasonEnd == nil || *showGroup.SeasonEnd != 2 {
		t.Errorf("expected season range S02-S02 for state=downloaded filter, got start=%v end=%v", showGroup.SeasonStart, showGroup.SeasonEnd)
	}

	// content_type=movies excludes tvshows/unmatched-tvshows entries entirely.
	respMovies := listItemGroupsRequest(t, server, "?content_type=movies")
	if respMovies.Total != 2 {
		t.Fatalf("expected 2 groups (movie + unmatched_movies) for content_type=movies, got %d: %+v", respMovies.Total, respMovies.Data)
	}
	for _, g := range respMovies.Data {
		if g.Type == "tvshow" || g.Type == "unmatched_tvshows" {
			t.Errorf("content_type=movies leaked a tvshow-related group: %+v", g)
		}
	}
}

func TestListItemGroups_ReportsLatestProcessingLogID(t *testing.T) {
	db := setupTestDB(t)

	movie := models.Movie{TMDBID: 111, TMDBTitle: "The Matrix", TMDBYear: 1999}
	db.Create(&movie)

	olderRun := models.ProcessingLog{Status: "completed"}
	db.Create(&olderRun)
	newerRun := models.ProcessingLog{Status: "completed"}
	db.Create(&newerRun)

	base := time.Now()
	lines := []models.ProcessedLine{
		{LineContent: "l1", LineHash: "h1", TvgName: "Matrix 1", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, ProcessingLogID: &olderRun.ID, CreatedAt: base, UpdatedAt: base},
		{LineContent: "l2", LineHash: "h2", TvgName: "Matrix 2", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, ProcessingLogID: &newerRun.ID, CreatedAt: base.Add(time.Hour), UpdatedAt: base},
	}
	for i := range lines {
		if err := db.Create(&lines[i]).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "")

	if resp.Total != 1 || len(resp.Data) != 1 {
		t.Fatalf("expected a single movie group, got total=%d data=%+v", resp.Total, resp.Data)
	}
	group := resp.Data[0]
	if group.LatestProcessingLogID == nil || *group.LatestProcessingLogID != newerRun.ID {
		t.Fatalf("expected latest_processing_log_id=%d (matching latest_activity's run), got %+v", newerRun.ID, group.LatestProcessingLogID)
	}
}

func TestListItemGroups_NullProcessingLogIDReportsNoValue(t *testing.T) {
	db := setupTestDB(t)

	movie := models.Movie{TMDBID: 111, TMDBTitle: "The Matrix", TMDBYear: 1999}
	db.Create(&movie)

	base := time.Now()
	line := models.ProcessedLine{
		LineContent: "l1", LineHash: "h1", TvgName: "Matrix 1", GroupTitle: "g",
		ContentType: "movies", State: "processed", MovieID: &movie.ID,
		ProcessingLogID: nil, CreatedAt: base, UpdatedAt: base,
	}
	if err := db.Create(&line).Error; err != nil {
		t.Fatalf("seed error: %v", err)
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "")

	if resp.Total != 1 || len(resp.Data) != 1 {
		t.Fatalf("expected a single movie group, got total=%d data=%+v", resp.Total, resp.Data)
	}
	group := resp.Data[0]
	if group.LatestProcessingLogID != nil {
		t.Fatalf("expected latest_processing_log_id to be absent for a group whose only item predates run attribution, got %v", *group.LatestProcessingLogID)
	}
}

func TestExpandGroup_ScopesToLatestProcessingRun(t *testing.T) {
	db := setupTestDB(t)

	movie := models.Movie{TMDBID: 111, TMDBTitle: "The Matrix", TMDBYear: 1999}
	db.Create(&movie)

	olderRun := models.ProcessingLog{Action: "process_m3u", Status: "success", StartedAt: time.Now()}
	db.Create(&olderRun)
	newerRun := models.ProcessingLog{Action: "process_m3u", Status: "success", StartedAt: time.Now()}
	db.Create(&newerRun)

	base := time.Now()
	lines := []models.ProcessedLine{
		{LineContent: "old-1", LineHash: "hold1", TvgName: "Matrix (old run)", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, ProcessingLogID: &olderRun.ID, CreatedAt: base, UpdatedAt: base},
		{LineContent: "new-1", LineHash: "hnew1", TvgName: "Matrix (new run)", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID, ProcessingLogID: &newerRun.ID, CreatedAt: base.Add(time.Hour), UpdatedAt: base},
	}
	for i := range lines {
		if err := db.Create(&lines[i]).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}

	server := NewServer()

	// Step 1: list groups, as the "Films & Séries" table does.
	groupsResp := listItemGroupsRequest(t, server, "")
	if groupsResp.Total != 1 || len(groupsResp.Data) != 1 {
		t.Fatalf("expected a single movie group, got total=%d data=%+v", groupsResp.Total, groupsResp.Data)
	}
	group := groupsResp.Data[0]
	if group.LatestProcessingLogID == nil || *group.LatestProcessingLogID != newerRun.ID {
		t.Fatalf("expected group's latest_processing_log_id=%d, got %+v", newerRun.ID, group.LatestProcessingLogID)
	}

	// Step 2: expand it, as the frontend does, scoped by movie_id + the group's
	// reported latest_processing_log_id.
	itemsResp := listItemsSorted(t, server, fmt.Sprintf("?movie_id=%d&processing_log_id=%d", *group.MovieID, *group.LatestProcessingLogID))
	if itemsResp.Total != 1 {
		t.Fatalf("expected only the newer run's item, got total=%d: %+v", itemsResp.Total, itemsResp.Data)
	}
	if itemsResp.Data[0].LineHash != "hnew1" {
		t.Errorf("expected the newer run's item (hnew1), got %+v", itemsResp.Data[0])
	}
}

func TestListItemGroups_ChannelsNeverAppear(t *testing.T) {
	db := setupTestDB(t)

	channel := models.Channel{Name: "News 24", GroupTitle: "g"}
	db.Create(&channel)

	line := models.ProcessedLine{
		LineContent: "channel-1", LineHash: "hc1", TvgName: "News", GroupTitle: "g",
		ContentType: "channels", State: "processed", ChannelID: &channel.ID,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := db.Create(&line).Error; err != nil {
		t.Fatalf("seed error: %v", err)
	}

	server := NewServer()
	resp := listItemGroupsRequest(t, server, "")

	if resp.Total != 0 || len(resp.Data) != 0 {
		t.Fatalf("expected no groups derived from channels, got total=%d data=%+v", resp.Total, resp.Data)
	}
}

// seedShowRun adds one episode per entry of states to the show (tmdb 333),
// attributed to run (nil = no run attribution), and returns nothing: callers
// read the result through the endpoint.
func seedShowRun(t *testing.T, db *gorm.DB, run *models.ProcessingLog, tag string, base time.Time, states []models.ProcessingState) {
	t.Helper()
	for i, st := range states {
		ep := models.TVShow{TMDBID: 333, TMDBTitle: "The Show", TMDBYear: 2020, Season: intPtr(4), Episode: intPtr(i + 1)}
		if err := db.Create(&ep).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
		line := models.ProcessedLine{
			LineContent: fmt.Sprintf("%s-%d", tag, i), LineHash: fmt.Sprintf("h%s%d", tag, i), TvgName: fmt.Sprintf("Show %s E%d", tag, i),
			GroupTitle: "g", ContentType: "tvshows", State: st, TVShowID: &ep.ID,
			CreatedAt: base.Add(time.Duration(i) * time.Minute), UpdatedAt: base,
		}
		if run != nil {
			line.ProcessingLogID = &run.ID
		}
		if err := db.Create(&line).Error; err != nil {
			t.Fatalf("seed error: %v", err)
		}
	}
}

func repeatState(st models.ProcessingState, n int) []models.ProcessingState {
	out := make([]models.ProcessingState, n)
	for i := range out {
		out[i] = st
	}
	return out
}

func TestListItemGroups_CountsCoverLatestRunOnly(t *testing.T) {
	db := setupTestDB(t)
	older := models.ProcessingLog{Status: "completed"}
	db.Create(&older)
	newer := models.ProcessingLog{Status: "completed"}
	db.Create(&newer)

	base := time.Now()
	seedShowRun(t, db, &older, "old", base, repeatState(models.StateDownloaded, 40))
	seedShowRun(t, db, &newer, "new", base.Add(time.Hour), append(repeatState(models.StateDownloaded, 8), models.StateFailed))

	resp := listItemGroupsRequest(t, NewServer(), "")
	if len(resp.Data) != 1 {
		t.Fatalf("expected one group, got %+v", resp.Data)
	}
	g := resp.Data[0]
	if g.ItemCount != 9 {
		t.Errorf("expected item_count 9, got %d", g.ItemCount)
	}
	if g.StateCounts["downloaded"] != 8 || g.StateCounts["failed"] != 1 || len(g.StateCounts) != 2 {
		t.Errorf("expected {downloaded:8, failed:1}, got %v", g.StateCounts)
	}
}

func TestListItemGroups_CountsRespectStateFilter(t *testing.T) {
	db := setupTestDB(t)
	run := models.ProcessingLog{Status: "completed"}
	db.Create(&run)
	seedShowRun(t, db, &run, "r", time.Now(), append(repeatState(models.StateDownloaded, 8), models.StateFailed))

	resp := listItemGroupsRequest(t, NewServer(), "?state=downloaded")
	if len(resp.Data) != 1 {
		t.Fatalf("expected one group, got %+v", resp.Data)
	}
	g := resp.Data[0]
	if g.ItemCount != 8 || g.StateCounts["downloaded"] != 8 {
		t.Errorf("expected item_count 8 / downloaded 8, got %d / %v", g.ItemCount, g.StateCounts)
	}
	if _, ok := g.StateCounts["failed"]; ok {
		t.Errorf("failed must be absent under state=downloaded, got %v", g.StateCounts)
	}
}

func TestListItemGroups_CountsFallBackToFullHistoryWithoutRunAttribution(t *testing.T) {
	db := setupTestDB(t)
	seedShowRun(t, db, nil, "u", time.Now(), []models.ProcessingState{models.StateDownloaded, models.StateDownloaded, models.StatePending})

	resp := listItemGroupsRequest(t, NewServer(), "")
	g := resp.Data[0]
	if g.ItemCount != 3 || g.StateCounts["downloaded"] != 2 || g.StateCounts["pending"] != 1 {
		t.Errorf("expected all 3 rows counted, got %d / %v", g.ItemCount, g.StateCounts)
	}
}

func TestListItemGroups_MovieReportsOneItem(t *testing.T) {
	db := setupTestDB(t)
	run := models.ProcessingLog{Status: "completed"}
	db.Create(&run)
	movie := models.Movie{TMDBID: 444, TMDBTitle: "One Movie", TMDBYear: 2001}
	db.Create(&movie)
	line := models.ProcessedLine{LineContent: "m", LineHash: "hm", TvgName: "One Movie", GroupTitle: "g", ContentType: "movies",
		State: models.StateDownloaded, MovieID: &movie.ID, ProcessingLogID: &run.ID, CreatedAt: time.Now(), UpdatedAt: time.Now()}
	db.Create(&line)

	resp := listItemGroupsRequest(t, NewServer(), "")
	g := resp.Data[0]
	if g.Type != "movie" || g.ItemCount != 1 || g.StateCounts["downloaded"] != 1 || len(g.StateCounts) != 1 {
		t.Errorf("expected a single downloaded item, got %+v", g)
	}
}

func TestListItemGroups_UnmatchedPseudoGroupsReportCounts(t *testing.T) {
	db := setupTestDB(t)
	now := time.Now()
	lines := []models.ProcessedLine{
		{LineContent: "u1", LineHash: "hu1", TvgName: "Unknown A", GroupTitle: "g", ContentType: "movies", State: models.StateProcessed, CreatedAt: now, UpdatedAt: now},
		{LineContent: "u2", LineHash: "hu2", TvgName: "Unknown B", GroupTitle: "g", ContentType: "movies", State: models.StateFailed, CreatedAt: now, UpdatedAt: now},
		{LineContent: "u3", LineHash: "hu3", TvgName: "Unknown S", GroupTitle: "g", ContentType: "tvshows", State: models.StatePending, CreatedAt: now, UpdatedAt: now},
	}
	for i := range lines {
		db.Create(&lines[i])
	}

	resp := listItemGroupsRequest(t, NewServer(), "")
	byType := map[string]ItemGroupResponse{}
	for _, g := range resp.Data {
		byType[g.Type] = g
	}
	if g := byType["unmatched_movies"]; g.ItemCount != 2 || g.StateCounts["processed"] != 1 || g.StateCounts["failed"] != 1 {
		t.Errorf("unmatched_movies counts wrong: %+v", g)
	}
	if g := byType["unmatched_tvshows"]; g.ItemCount != 1 || g.StateCounts["pending"] != 1 {
		t.Errorf("unmatched_tvshows counts wrong: %+v", g)
	}
}

// A state added to models.ProcessingState but not to the grouped aggregate
// must fail here rather than silently vanish from state_counts.
func TestListItemGroups_EveryProcessingStateIsCounted(t *testing.T) {
	db := setupTestDB(t)
	run := models.ProcessingLog{Status: "completed"}
	db.Create(&run)
	seedShowRun(t, db, &run, "all", time.Now(), models.AllProcessingStates)

	g := listItemGroupsRequest(t, NewServer(), "").Data[0]
	if g.ItemCount != len(models.AllProcessingStates) {
		t.Errorf("expected item_count %d, got %d", len(models.AllProcessingStates), g.ItemCount)
	}
	for _, st := range models.AllProcessingStates {
		if g.StateCounts[string(st)] != 1 {
			t.Errorf("state %q not counted in state_counts: %v", st, g.StateCounts)
		}
	}
}

func TestListItemGroups_CountsDoNotChangeOrderingOrTotal(t *testing.T) {
	db := setupTestDB(t)
	run := models.ProcessingLog{Status: "completed"}
	db.Create(&run)
	seedShowRun(t, db, &run, "show", time.Now(), repeatState(models.StateDownloaded, 3))
	movie := models.Movie{TMDBID: 555, TMDBTitle: "Later Movie", TMDBYear: 2010}
	db.Create(&movie)
	later := time.Now().Add(time.Hour)
	db.Create(&models.ProcessedLine{LineContent: "lm", LineHash: "hlm", TvgName: "Later Movie", GroupTitle: "g", ContentType: "movies",
		State: models.StateProcessed, MovieID: &movie.ID, ProcessingLogID: &run.ID, CreatedAt: later, UpdatedAt: later})

	resp := listItemGroupsRequest(t, NewServer(), "?limit=1")
	if resp.Total != 2 || len(resp.Data) != 1 || resp.Data[0].Type != "movie" {
		t.Errorf("expected total 2 and newest group first, got total=%d data=%+v", resp.Total, resp.Data)
	}
}

func TestListItemGroups_PosterPath(t *testing.T) {
	db := setupTestDB(t)
	poster := "/poster.jpg"
	movie := models.Movie{TMDBID: 111, TMDBTitle: "With Poster", TMDBYear: 1999, PosterPath: &poster}
	db.Create(&movie)
	show := models.TVShow{TMDBID: 222, TMDBTitle: "Show With Poster", TMDBYear: 2020, PosterPath: &poster}
	db.Create(&show)
	db.Create(&models.ProcessedLine{LineContent: "m", LineHash: "m", TvgName: "m", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID})
	db.Create(&models.ProcessedLine{LineContent: "t", LineHash: "t", TvgName: "t", GroupTitle: "g", ContentType: "tvshows", State: "processed", TVShowID: &show.ID})
	db.Create(&models.ProcessedLine{LineContent: "u", LineHash: "u", TvgName: "u", GroupTitle: "g", ContentType: "movies", State: "processed"})

	resp := listItemGroupsRequest(t, NewServer(), "")
	if len(resp.Data) != 3 {
		t.Fatalf("expected 3 groups, got %d", len(resp.Data))
	}
	for _, g := range resp.Data {
		if g.Type == "unmatched_movies" {
			if g.PosterPath != nil {
				t.Errorf("unmatched group must have no poster, got %q", *g.PosterPath)
			}
		} else if g.PosterPath == nil || *g.PosterPath != poster {
			t.Errorf("group %s: expected poster %q, got %v", g.Type, poster, g.PosterPath)
		}
	}
}

// A page past the end carries no row, so the totals must still be reported.
func TestListItemGroups_PagePastTheEndKeepsTotal(t *testing.T) {
	db := setupTestDB(t)

	movie := models.Movie{TMDBID: 111, TMDBTitle: "The Matrix", TMDBYear: 1999}
	db.Create(&movie)
	db.Create(&models.ProcessedLine{LineContent: "l1", LineHash: "h1", TvgName: "Matrix", GroupTitle: "g", ContentType: "movies", State: "processed", MovieID: &movie.ID})

	resp := listItemGroupsRequest(t, NewServer(), "?limit=10&offset=10")

	if len(resp.Data) != 0 || resp.Total != 1 || resp.TotalPages != 1 {
		t.Errorf("expected an empty page with total 1 and 1 page, got %d rows, total %d, %d pages", len(resp.Data), resp.Total, resp.TotalPages)
	}
}
