package api

import (
	"fmt"
	"io"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glefebvre/stalkeer/internal/classifier"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/downloader"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/fileparser"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/settings"
	"gorm.io/gorm"
)

// listProcessingLogs returns a paginated list of background processing logs
func (s *Server) listProcessingLogs(c *gin.Context) {
	db := database.Get()
	limit, offset := parsePagination(c)
	status := c.Query("status")

	query := db.Model(&models.ProcessingLog{})
	if status != "" {
		query = query.Where("status = ?", status)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to count processing logs")
		return
	}

	var logs []models.ProcessingLog
	if err := query.Order("created_at desc").Limit(limit).Offset(offset).Find(&logs).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to fetch processing logs")
		return
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))

	c.JSON(http.StatusOK, PaginatedResponse{
		Data:       logs,
		Total:      total,
		Limit:      limit,
		Offset:     offset,
		TotalPages: totalPages,
	})
}

// listDownloads returns a paginated list of downloads with status filtering
func (s *Server) listDownloads(c *gin.Context) {
	db := database.Get()
	limit, offset := parsePagination(c)
	status := c.Query("status")

	query := db.Model(&models.DownloadInfo{})
	if status != "" {
		query = query.Where("status = ?", status)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to count downloads")
		return
	}

	var downloads []models.DownloadInfo
	if err := query.Order("updated_at desc").Limit(limit).Offset(offset).Find(&downloads).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to fetch downloads")
		return
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))

	c.JSON(http.StatusOK, PaginatedResponse{
		Data:       downloads,
		Total:      total,
		Limit:      limit,
		Offset:     offset,
		TotalPages: totalPages,
	})
}

// downloadStatusRankOrder builds the ORDER BY expression ranking download
// statuses (see models.DownloadStatusRank), then most recently updated first.
func downloadStatusRankOrder() string {
	var sb strings.Builder
	sb.WriteString("CASE download_info.status")
	statuses := make([]string, 0, len(models.DownloadStatusRank))
	for st := range models.DownloadStatusRank {
		statuses = append(statuses, string(st))
	}
	sort.Strings(statuses)
	for _, st := range statuses {
		fmt.Fprintf(&sb, " WHEN '%s' THEN %d", st, models.DownloadStatusRank[models.DownloadStatus(st)])
	}
	fmt.Fprintf(&sb, " ELSE %d END, download_info.updated_at DESC", models.DownloadStatusDefaultRank)
	return sb.String()
}

// escapeLikePattern escapes the LIKE wildcards of user input (used with ESCAPE '\').
func escapeLikePattern(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// applyDownloadsContentFilters adds the type and search predicates as EXISTS
// subqueries, so no row is duplicated and no DISTINCT (incompatible with the
// rank ORDER BY on PostgreSQL) is needed.
func applyDownloadsContentFilters(db *gorm.DB, query *gorm.DB, contentType, search string) *gorm.DB {
	if contentType != "" {
		query = query.Where("EXISTS (SELECT 1 FROM processed_lines pl WHERE pl.download_info_id = download_info.id AND pl.content_type = ?)", contentType)
	}
	if search != "" {
		op := getLikeOp(db)
		pattern := "%" + escapeLikePattern(search) + "%"
		query = query.Where(
			"(download_info.download_path "+op+" ? ESCAPE '\\' OR EXISTS ("+
				"SELECT 1 FROM processed_lines pl "+
				"LEFT JOIN movies m ON m.id = pl.movie_id "+
				"LEFT JOIN tvshows t ON t.id = pl.tv_show_id "+
				"WHERE pl.download_info_id = download_info.id AND ("+
				"m.tmdb_title "+op+" ? ESCAPE '\\' OR t.tmdb_title "+op+" ? ESCAPE '\\' OR pl.tvg_name "+op+" ? ESCAPE '\\')))",
			pattern, pattern, pattern, pattern)
	}
	return query
}

// listDownloadsEnriched returns a paginated, metadata-enriched list of downloads with advanced filtering
func (s *Server) listDownloadsEnriched(c *gin.Context) {
	db := database.Get()
	limit, offset := parsePagination(c)
	status := c.Query("status")
	contentType := c.Query("type")
	problem := c.Query("problem")
	search := strings.TrimSpace(c.Query("search"))

	newBase := func() *gorm.DB {
		return applyDownloadsContentFilters(db, db.Model(&models.DownloadInfo{}), contentType, search)
	}

	query := newBase()
	switch status {
	case "":
	case "active":
		query = query.Where("download_info.status <> ?", string(models.DownloadStatusCancelled))
	default:
		query = query.Where("download_info.status = ?", status)
	}

	duplicateSiblings, err := buildDuplicateSiblingsByDownloadID(db)
	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_error", "failed to evaluate duplicate download groups")
		return
	}

	var total int64
	var cancelledHidden int64
	var enriched []DownloadEnrichedResponse

	if problem != "" {
		// The problem predicate is evaluated on parsed file metadata (fileparser),
		// not a DB column, so it can't be pushed into the SQL WHERE clause: fetch
		// the full status/type-matched set, filter in Go, then paginate the
		// filtered slice so total/total_pages reflect the actual filtered count.
		var downloads []models.DownloadInfo
		if err := query.Preload("ProcessedLines.Movie").
			Preload("ProcessedLines.TVShow").
			Order(downloadStatusRankOrder()).
			Find(&downloads).Error; err != nil {
			respondError(c, http.StatusInternalServerError, "database_error", "failed to fetch downloads")
			return
		}

		filtered := make([]DownloadEnrichedResponse, 0, len(downloads))
		for _, dl := range downloads {
			resp := enrichDownloadInfo(dl, duplicateSiblings)
			if matchesProblem(resp, problem) {
				filtered = append(filtered, resp)
			}
		}

		if status == "active" {
			var cancelled []models.DownloadInfo
			if err := newBase().Where("download_info.status = ?", string(models.DownloadStatusCancelled)).
				Preload("ProcessedLines.Movie").
				Preload("ProcessedLines.TVShow").
				Find(&cancelled).Error; err != nil {
				respondError(c, http.StatusInternalServerError, "database_error", "failed to count cancelled downloads")
				return
			}
			for _, dl := range cancelled {
				if matchesProblem(enrichDownloadInfo(dl, duplicateSiblings), problem) {
					cancelledHidden++
				}
			}
		}

		total = int64(len(filtered))
		start := offset
		if start > len(filtered) {
			start = len(filtered)
		}
		end := start + limit
		if end > len(filtered) {
			end = len(filtered)
		}
		enriched = filtered[start:end]
	} else {
		if err := query.Count(&total).Error; err != nil {
			respondError(c, http.StatusInternalServerError, "database_error", "failed to count downloads")
			return
		}

		if status == "active" {
			if err := newBase().Where("download_info.status = ?", string(models.DownloadStatusCancelled)).
				Count(&cancelledHidden).Error; err != nil {
				respondError(c, http.StatusInternalServerError, "database_error", "failed to count cancelled downloads")
				return
			}
		}

		var downloads []models.DownloadInfo
		if err := query.Preload("ProcessedLines.Movie").
			Preload("ProcessedLines.TVShow").
			Order(downloadStatusRankOrder()).
			Limit(limit).Offset(offset).
			Find(&downloads).Error; err != nil {
			respondError(c, http.StatusInternalServerError, "database_error", "failed to fetch downloads")
			return
		}

		enriched = make([]DownloadEnrichedResponse, 0, len(downloads))
		for _, dl := range downloads {
			enriched = append(enriched, enrichDownloadInfo(dl, duplicateSiblings))
		}
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))

	c.JSON(http.StatusOK, DownloadsListResponse{
		PaginatedResponse: PaginatedResponse{
			Data:       enriched,
			Total:      total,
			Limit:      limit,
			Offset:     offset,
			TotalPages: totalPages,
		},
		CancelledHidden: cancelledHidden,
	})
}

// buildDuplicateSiblingsByDownloadID evaluates the Duplicate Group Definition
// once (capability duplicate-download-detection) and returns, for every
// download_info id that is part of a duplicate group, the detail of its
// sibling occurrence(s) in that same group (every other occurrence, not
// itself).
func buildDuplicateSiblingsByDownloadID(db *gorm.DB) (map[uint][]DuplicateSiblingInfo, error) {
	groups, err := database.FindDuplicateDownloadGroups(db)
	if err != nil {
		return nil, err
	}

	siblings := make(map[uint][]DuplicateSiblingInfo)
	for _, group := range groups {
		for _, occ := range group.Occurrences {
			for _, other := range group.Occurrences {
				if other.DownloadInfoID == occ.DownloadInfoID {
					continue
				}
				siblings[occ.DownloadInfoID] = append(siblings[occ.DownloadInfoID], DuplicateSiblingInfo{
					DownloadInfoID: other.DownloadInfoID,
					DownloadPath:   other.DownloadPath,
					CompletedAt:    other.CompletedAt,
				})
			}
		}
	}
	return siblings, nil
}

func enrichDownloadInfo(dl models.DownloadInfo, duplicateSiblings map[uint][]DuplicateSiblingInfo) DownloadEnrichedResponse {
	resp := DownloadEnrichedResponse{
		ID:                dl.ID,
		URL:               dl.URL,
		Status:            dl.Status,
		DownloadPath:      dl.DownloadPath,
		TargetPath:        dl.TargetPath,
		StagingPath:       dl.StagingPath,
		FileSize:          dl.FileSize,
		BytesDownloaded:   dl.BytesDownloaded,
		TotalBytes:        dl.TotalBytes,
		RetryCount:        dl.RetryCount,
		ErrorMessage:      dl.ErrorMessage,
		UpdatedAt:         dl.UpdatedAt,
		CompletedAt:       dl.CompletedAt,
		DuplicateSiblings: duplicateSiblings[dl.ID],
	}

	var contentYear *int
	if len(dl.ProcessedLines) > 0 {
		contentInfo := buildContentInfo(dl.ProcessedLines[0])
		resp.Content = contentInfo
		contentYear = contentInfo.Year
	}

	// file_info describes the file's expected shape (folder/name/format/resolution).
	// download_path is only guaranteed to be the real, final, correctly-extensioned
	// path once the download is completed: force-download prefills it early with an
	// extensionless resume-target base path (see force_download.go persistForceDownloadPath),
	// so prefer target_path (URL-guessed extension) while the download isn't done yet.
	fileInfoSourcePath := dl.DownloadPath
	if dl.Status != string(models.DownloadStatusCompleted) && dl.TargetPath != nil && *dl.TargetPath != "" {
		fileInfoSourcePath = dl.TargetPath
	}
	if fileInfoSourcePath != nil && *fileInfoSourcePath != "" {
		resp.FileInfo = fileparser.Parse(*fileInfoSourcePath, contentYear)
	}

	// Renaming always operates on the real file, so it stays tied to download_path only.
	if dl.DownloadPath != nil && *dl.DownloadPath != "" {
		renameName := renameFolderName(*dl.DownloadPath)
		resp.RenameFolderName = &renameName
	}

	return resp
}

func buildContentInfo(pl models.ProcessedLine) *ContentInfo {
	info := &ContentInfo{ItemID: pl.ID}

	if pl.Resolution != nil {
		info.Resolution = pl.Resolution
	}

	if pl.Movie != nil {
		info.Type = "movies"
		info.Title = pl.Movie.TMDBTitle
		info.Year = &pl.Movie.TMDBYear
		info.Genres = pl.Movie.TMDBGenres
		info.Duration = pl.Movie.Duration
		movie := toMovieResponse(*pl.Movie)
		info.Movie = &movie
		return info
	}

	if pl.TVShow != nil {
		info.Type = "tvshows"
		title := pl.TVShow.TMDBTitle
		if pl.TVShow.Season != nil && pl.TVShow.Episode != nil {
			title = fmt.Sprintf("%s S%02dE%02d", pl.TVShow.TMDBTitle, *pl.TVShow.Season, *pl.TVShow.Episode)
		}
		info.Title = title
		info.Year = &pl.TVShow.TMDBYear
		info.Genres = pl.TVShow.TMDBGenres
		info.Season = pl.TVShow.Season
		info.Episode = pl.TVShow.Episode
		show := toTVShowResponse(*pl.TVShow)
		info.TVShow = &show
		return info
	}

	info.Type = string(pl.ContentType)
	if info.Type == "" {
		info.Type = "uncategorized"
	}
	info.Title = pl.TvgName
	return info
}

func matchesProblem(resp DownloadEnrichedResponse, filter string) bool {
	if filter == "" {
		return true
	}
	values := strings.Split(filter, ",")
	for _, value := range values {
		if matchesSingleProblem(resp, value) {
			return true
		}
	}
	return false
}

func matchesSingleProblem(resp DownloadEnrichedResponse, filter string) bool {
	if filter == "duplicate_download" {
		return len(resp.DuplicateSiblings) > 0
	}
	if resp.FileInfo == nil {
		return false
	}
	switch filter {
	case "missing_year":
		return !resp.FileInfo.HasYearInPath
	case "year_mismatch":
		return resp.FileInfo.YearMismatch
	case "unknown_format":
		return !resp.FileInfo.IsValidFormat
	case "low_quality":
		if resp.FileInfo.DetectedRes == nil {
			return false
		}
		res := *resp.FileInfo.DetectedRes
		return res == "480p" || res == "360p"
	default:
		return true
	}
}

// getConfigPaths returns configured default storage directories
func (s *Server) getConfigPaths(c *gin.Context) {
	cfg := settings.Effective()
	c.JSON(http.StatusOK, gin.H{
		"movies_path":  cfg.Downloads.MoviesPath,
		"tvshows_path": cfg.Downloads.TVShowsPath,
	})
}

// MoveDownloadRequest represents folder move payload
type MoveDownloadRequest struct {
	DestinationParentDir string `json:"destination_parent_dir" binding:"required"`
}

// moveMovieFolder moves the entire movie folder to a new parent folder
func (s *Server) moveMovieFolder(c *gin.Context) {
	db := database.Get()
	id := c.Param("id")

	var movie models.Movie
	if err := db.Preload("ProcessedLines").First(&movie, id).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			respondError(c, http.StatusNotFound, "not_found", "Movie not found")
			return
		}
		respondError(c, http.StatusInternalServerError, "database_error", "Failed to fetch movie")
		return
	}

	var currentMovieDir string
	var downloadInfos []models.DownloadInfo

	for _, line := range movie.ProcessedLines {
		if line.DownloadInfoID != nil {
			var dl models.DownloadInfo
			if err := db.First(&dl, *line.DownloadInfoID).Error; err == nil && dl.DownloadPath != nil && *dl.DownloadPath != "" {
				downloadInfos = append(downloadInfos, dl)
				if currentMovieDir == "" {
					currentMovieDir = filepath.Dir(*dl.DownloadPath)
				}
			}
		}
	}

	if currentMovieDir == "" {
		respondError(c, http.StatusBadRequest, "no_completed_downloads", "No completed downloads with valid file paths found for this movie")
		return
	}

	var req MoveDownloadRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "validation_error", err.Error())
		return
	}

	movieFolderName := filepath.Base(currentMovieDir)
	targetMovieDir := filepath.Join(req.DestinationParentDir, movieFolderName)

	if filepath.Clean(currentMovieDir) == filepath.Clean(targetMovieDir) {
		respondError(c, http.StatusBadRequest, "same_directory", "Target movie directory is the same as the current directory")
		return
	}

	// Ensure destination base folder exists
	if err := os.MkdirAll(req.DestinationParentDir, 0755); err != nil {
		respondError(c, http.StatusInternalServerError, "fs_error", "Failed to create target base directory: "+err.Error())
		return
	}

	// Execute physical movement on disk
	if err := MoveDir(currentMovieDir, targetMovieDir); err != nil {
		respondError(c, http.StatusInternalServerError, "move_failed", "Failed to move physical folder: "+err.Error())
		return
	}

	// Atomically update associated download info records in database
	err := db.Transaction(func(tx *gorm.DB) error {
		for _, dl := range downloadInfos {
			oldPath := *dl.DownloadPath
			newPath := filepath.Join(targetMovieDir, filepath.Base(oldPath))
			if err := tx.Model(&models.DownloadInfo{}).Where("id = ?", dl.ID).Update("download_path", newPath).Error; err != nil {
				return err
			}
		}
		return nil
	})

	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_update_failed", "Directory moved successfully on disk, but database path updates failed: "+err.Error())
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status":   "success",
		"new_path": targetMovieDir,
	})
}

// moveTVShowFolder moves the entire TV show folder (all seasons) to a new parent folder
func (s *Server) moveTVShowFolder(c *gin.Context) {
	db := database.Get()
	id := c.Param("id")

	var tvShow models.TVShow
	if err := db.Preload("ProcessedLines").First(&tvShow, id).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			respondError(c, http.StatusNotFound, "not_found", "TV show not found")
			return
		}
		respondError(c, http.StatusInternalServerError, "database_error", "Failed to fetch TV show")
		return
	}

	var seriesDir string
	var downloadInfos []models.DownloadInfo

	for _, line := range tvShow.ProcessedLines {
		if line.DownloadInfoID != nil {
			var dl models.DownloadInfo
			if err := db.First(&dl, *line.DownloadInfoID).Error; err == nil && dl.DownloadPath != nil && *dl.DownloadPath != "" {
				downloadInfos = append(downloadInfos, dl)
				if seriesDir == "" {
					parentDir := filepath.Dir(*dl.DownloadPath)
					grandparentDir := filepath.Dir(parentDir)

					if strings.HasPrefix(strings.ToLower(filepath.Base(parentDir)), "season") {
						seriesDir = grandparentDir
					} else {
						seriesDir = parentDir
					}
				}
			}
		}
	}

	if seriesDir == "" {
		respondError(c, http.StatusBadRequest, "no_completed_downloads", "No completed downloads with valid paths found for this TV show")
		return
	}

	var req MoveDownloadRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "validation_error", err.Error())
		return
	}

	seriesFolderName := filepath.Base(seriesDir)
	targetSeriesDir := filepath.Join(req.DestinationParentDir, seriesFolderName)

	if filepath.Clean(seriesDir) == filepath.Clean(targetSeriesDir) {
		respondError(c, http.StatusBadRequest, "same_directory", "Target series directory is the same as the current directory")
		return
	}

	// Ensure destination base folder exists
	if err := os.MkdirAll(req.DestinationParentDir, 0755); err != nil {
		respondError(c, http.StatusInternalServerError, "fs_error", "Failed to create target base directory: "+err.Error())
		return
	}

	// Execute physical movement on disk
	if err := MoveDir(seriesDir, targetSeriesDir); err != nil {
		respondError(c, http.StatusInternalServerError, "move_failed", "Failed to move physical TV show directory: "+err.Error())
		return
	}

	// Atomically update associated download info records in database
	err := db.Transaction(func(tx *gorm.DB) error {
		for _, dl := range downloadInfos {
			oldPath := *dl.DownloadPath
			relPath, err := filepath.Rel(seriesDir, oldPath)
			if err != nil {
				return err
			}
			newPath := filepath.Join(targetSeriesDir, relPath)
			if err := tx.Model(&models.DownloadInfo{}).Where("id = ?", dl.ID).Update("download_path", newPath).Error; err != nil {
				return err
			}
		}
		return nil
	})

	if err != nil {
		respondError(c, http.StatusInternalServerError, "database_update_failed", "Directory moved successfully on disk, but database path updates failed: "+err.Error())
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status":   "success",
		"new_path": targetSeriesDir,
	})
}

// MoveDir moves a directory from src to dst, trying rename first, then copy+verify+delete fallbacks
func MoveDir(src, dst string) error {
	if err := os.Rename(src, dst); err == nil {
		return nil
	}

	if err := copyDir(src, dst); err != nil {
		_ = os.RemoveAll(dst)
		return fmt.Errorf("recursive copy failed: %w", err)
	}

	srcSize, srcCount, err := getDirInfo(src)
	if err != nil {
		_ = os.RemoveAll(dst)
		return fmt.Errorf("failed to gather source directory information: %w", err)
	}

	dstSize, dstCount, err := getDirInfo(dst)
	if err != nil {
		_ = os.RemoveAll(dst)
		return fmt.Errorf("failed to gather destination directory information: %w", err)
	}

	if srcSize != dstSize || srcCount != dstCount {
		_ = os.RemoveAll(dst)
		return fmt.Errorf("size or count mismatch: srcSize=%d dstSize=%d srcCount=%d dstCount=%d", srcSize, dstSize, srcCount, dstCount)
	}

	return os.RemoveAll(src)
}

func copyDir(src, dst string) error {
	info, err := os.Stat(src)
	if err != nil {
		return err
	}

	if err := os.MkdirAll(dst, info.Mode()); err != nil {
		return err
	}

	entries, err := os.ReadDir(src)
	if err != nil {
		return err
	}

	for _, entry := range entries {
		srcPath := filepath.Join(src, entry.Name())
		dstPath := filepath.Join(dst, entry.Name())

		if entry.IsDir() {
			if err := copyDir(srcPath, dstPath); err != nil {
				return err
			}
		} else {
			if err := copyFile(srcPath, dstPath); err != nil {
				return err
			}
		}
	}

	return nil
}

func copyFile(src, dst string) error {
	srcFile, err := os.Open(src)
	if err != nil {
		return err
	}
	defer srcFile.Close()

	info, err := srcFile.Stat()
	if err != nil {
		return err
	}

	dstFile, err := os.OpenFile(dst, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, info.Mode())
	if err != nil {
		return err
	}
	defer dstFile.Close()

	if _, err := io.Copy(dstFile, srcFile); err != nil {
		return err
	}

	return nil
}

func getDirInfo(path string) (int64, int, error) {
	var size int64
	var count int

	err := filepath.Walk(path, func(_ string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		if !info.IsDir() {
			size += info.Size()
			count++
		}
		return nil
	})

	return size, count, err
}

// osRename is a package-level indirection over os.Rename so tests can force the
// cross-device copy-fallback path in moveSingleFile.
var osRename = os.Rename

// moveSingleFile moves a single file from src to dst, creating the destination
// directory if needed, trying os.Rename first (fast, atomic) and falling back to
// copy+verify+delete for cross-filesystem moves (mirrors moveFile in
// internal/downloader/downloader.go).
func moveSingleFile(src, dst string) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0755); err != nil {
		return fmt.Errorf("failed to create destination directory: %w", err)
	}

	if err := osRename(src, dst); err == nil {
		return nil
	}

	if err := copyFile(src, dst); err != nil {
		return fmt.Errorf("copy failed: %w", err)
	}

	srcInfo, err := os.Stat(src)
	if err != nil {
		os.Remove(dst)
		return fmt.Errorf("failed to stat source: %w", err)
	}

	dstInfo, err := os.Stat(dst)
	if err != nil {
		os.Remove(dst)
		return fmt.Errorf("failed to stat destination: %w", err)
	}

	if srcInfo.Size() != dstInfo.Size() {
		os.Remove(dst)
		return fmt.Errorf("file size mismatch after copy: src=%d dst=%d", srcInfo.Size(), dstInfo.Size())
	}

	return os.Remove(src)
}

// tvSeasonPathInfo describes a TV episode's path when its parent directory
// follows the "Season NN" convention.
type tvSeasonPathInfo struct {
	SeriesRoot string
	SeasonDir  string
	Season     int
}

// detectTVSeasonPath detects whether downloadPath's parent directory follows the
// "Season NN" convention (same prefix check already used by moveTVShowFolder) and,
// if so, returns the series root, season directory, and season number.
func detectTVSeasonPath(downloadPath string) (*tvSeasonPathInfo, bool) {
	seasonDir := filepath.Dir(downloadPath)
	seasonName := filepath.Base(seasonDir)

	if !strings.HasPrefix(strings.ToLower(seasonName), "season") {
		return nil, false
	}

	var season int
	if _, err := fmt.Sscanf(seasonName, "Season %d", &season); err != nil {
		return nil, false
	}

	return &tvSeasonPathInfo{
		SeriesRoot: filepath.Dir(seasonDir),
		SeasonDir:  seasonDir,
		Season:     season,
	}, true
}

// renameFolderName returns the folder name that a rename operation should
// treat as the current name of downloadPath's parent folder: the series root
// name when downloadPath's parent directory follows the "Season NN"
// convention, otherwise the immediate parent directory's basename.
func renameFolderName(downloadPath string) string {
	if info, ok := detectTVSeasonPath(downloadPath); ok {
		return filepath.Base(info.SeriesRoot)
	}
	return filepath.Base(filepath.Dir(downloadPath))
}

// RenameDownloadRequest represents the payload for renaming a single download's parent folder
type RenameDownloadRequest struct {
	NewName              string  `json:"new_name" binding:"required"`
	DestinationParentDir *string `json:"destination_parent_dir"`
}

// renameDownload renames the parent folder of exactly one downloaded item
// (a movie's file, or a single TV episode's file), identified by its
// download_info id, without touching any other download that shares the same
// original parent directory.
func (s *Server) renameDownload(c *gin.Context) {
	db := database.Get()
	id := c.Param("id")

	var dl models.DownloadInfo
	if err := db.First(&dl, id).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			respondError(c, http.StatusNotFound, "not_found", "Download not found")
			return
		}
		respondError(c, http.StatusInternalServerError, "database_error", "Failed to fetch download")
		return
	}

	if dl.DownloadPath == nil || *dl.DownloadPath == "" {
		respondError(c, http.StatusBadRequest, "validation_error", "Download has no completed file to rename")
		return
	}

	var req RenameDownloadRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "validation_error", err.Error())
		return
	}

	dest := computeRenameDestination(*dl.DownloadPath, req.NewName, req.DestinationParentDir)

	if _, err := os.Stat(dest.NewFilePath); err == nil {
		respondError(c, http.StatusBadRequest, "rename_target_exists", "A file already exists at the destination path")
		return
	} else if !os.IsNotExist(err) {
		respondError(c, http.StatusInternalServerError, "fs_error", "Failed to check destination path: "+err.Error())
		return
	}

	if err := moveSingleFile(*dl.DownloadPath, dest.NewFilePath); err != nil {
		respondError(c, http.StatusInternalServerError, "rename_failed", "Failed to move physical file: "+err.Error())
		return
	}

	if err := db.Transaction(func(tx *gorm.DB) error {
		return tx.Model(&models.DownloadInfo{}).Where("id = ?", dl.ID).Update("download_path", dest.NewFilePath).Error
	}); err != nil {
		respondError(c, http.StatusInternalServerError, "database_update_failed", "File moved successfully on disk, but database path update failed: "+err.Error())
		return
	}

	if dest.TVInfo != nil {
		if removeDirIfEmpty(dest.TVInfo.SeasonDir) {
			removeDirIfEmpty(dest.OldFolderPath)
		}
	} else {
		removeDirIfEmpty(dest.OldFolderPath)
	}

	c.JSON(http.StatusOK, gin.H{
		"status":   "success",
		"new_path": dest.NewFilePath,
	})
}

// renameDestination is the computed outcome of a rename: where the file should
// end up, and the original series/movie folder it is being moved out of.
type renameDestination struct {
	NewFilePath   string
	OldFolderPath string
	TVInfo        *tvSeasonPathInfo
}

// computeRenameDestination reconstructs the destination path for a rename using
// the same convention as buildMovieBasePath/buildTVShowBasePath
// (internal/downloader/path.go): newName replaces the {Title (Year)} segment
// used both as the folder name and as the file's basename prefix, and, for TV
// episodes, the season directory and the " - SxxExx.ext" filename suffix are
// preserved from the current path rather than rebuilt from TMDB metadata.
func computeRenameDestination(oldPath, newName string, destinationParentDir *string) renameDestination {
	oldFileName := filepath.Base(oldPath)

	var oldFolderPath, seasonDirName string
	var tvInfo *tvSeasonPathInfo
	if info, ok := detectTVSeasonPath(oldPath); ok {
		tvInfo = info
		oldFolderPath = info.SeriesRoot
		seasonDirName = filepath.Base(info.SeasonDir)
	} else {
		oldFolderPath = filepath.Dir(oldPath)
	}
	oldFolderName := renameFolderName(oldPath)

	destRoot := filepath.Dir(oldFolderPath)
	if destinationParentDir != nil && *destinationParentDir != "" {
		destRoot = *destinationParentDir
	}

	newFolderName := downloader.SanitizeFilename(newName)
	suffix := filepath.Ext(oldFileName)
	if strings.HasPrefix(oldFileName, oldFolderName) {
		suffix = oldFileName[len(oldFolderName):]
	}
	newFileName := newFolderName + suffix

	newFolderPath := filepath.Join(destRoot, newFolderName)
	newFilePath := filepath.Join(newFolderPath, newFileName)
	if tvInfo != nil {
		newFilePath = filepath.Join(newFolderPath, seasonDirName, newFileName)
	}

	return renameDestination{
		NewFilePath:   newFilePath,
		OldFolderPath: oldFolderPath,
		TVInfo:        tvInfo,
	}
}

// removeDirIfEmpty removes dir if it contains no entries. Best-effort: failures
// are logged but never surfaced to the caller, since the file has already been
// safely relocated by the time this runs.
func removeDirIfEmpty(dir string) bool {
	entries, err := os.ReadDir(dir)
	if err != nil || len(entries) != 0 {
		return false
	}

	if err := os.Remove(dir); err != nil {
		logger.AppLogger().WithFields(map[string]interface{}{
			"directory": dir,
		}).Warn("failed to remove emptied directory after rename: " + err.Error())
		return false
	}

	return true
}

// searchTMDBProxy queries movies or TV shows on TMDB safely from the backend.
func (s *Server) searchTMDBProxy(c *gin.Context) {
	if s.tmdbClient == nil {
		respondError(c, http.StatusServiceUnavailable, "tmdb_disabled", "TMDB integration is disabled or not configured")
		return
	}

	query := c.Query("query")
	if query == "" {
		respondError(c, http.StatusBadRequest, "invalid_request", "query parameter is required")
		return
	}

	mediaType := c.Query("type")
	if mediaType != "movie" && mediaType != "tvshow" {
		respondError(c, http.StatusBadRequest, "invalid_request", "type parameter must be either movie or tvshow")
		return
	}

	var results []TMDBSearchResult

	if mediaType == "movie" {
		var yearPtr *int
		if yearStr := c.Query("year"); yearStr != "" {
			if y, err := strconv.Atoi(yearStr); err == nil && y > 0 {
				yearPtr = &y
			}
		}

		movies, err := s.tmdbClient.SearchMovies(query, yearPtr)
		if err != nil {
			// If no results found, TMDB client returns error. Return empty array instead of 500.
			if strings.Contains(err.Error(), "no results found") {
				c.JSON(http.StatusOK, []TMDBSearchResult{})
				return
			}
			respondError(c, http.StatusInternalServerError, "tmdb_error", fmt.Sprintf("failed to search TMDB: %v", err))
			return
		}

		results = make([]TMDBSearchResult, len(movies))
		for i, m := range movies {
			results[i] = TMDBSearchResult{
				ID:            m.ID,
				Title:         m.Title,
				OriginalTitle: m.OriginalTitle,
				ReleaseDate:   m.ReleaseDate,
				Overview:      m.Overview,
				PosterPath:    m.PosterPath,
			}
		}
	} else {
		shows, err := s.tmdbClient.SearchTVShows(query)
		if err != nil {
			if strings.Contains(err.Error(), "no results found") {
				c.JSON(http.StatusOK, []TMDBSearchResult{})
				return
			}
			respondError(c, http.StatusInternalServerError, "tmdb_error", fmt.Sprintf("failed to search TMDB: %v", err))
			return
		}

		results = make([]TMDBSearchResult, len(shows))
		for i, show := range shows {
			results[i] = TMDBSearchResult{
				ID:            show.ID,
				Title:         show.Name,
				OriginalTitle: show.OriginalName,
				ReleaseDate:   show.FirstAirDate,
				Overview:      show.Overview,
				PosterPath:    show.PosterPath,
			}
		}
	}

	c.JSON(http.StatusOK, results)
}

// overrideItem manually associates a VOD item with a specific TMDB movie or TV show.
func (s *Server) overrideItem(c *gin.Context) {
	if s.tmdbClient == nil {
		respondError(c, http.StatusServiceUnavailable, "tmdb_disabled", "TMDB integration is disabled or not configured")
		return
	}

	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		respondError(c, http.StatusBadRequest, "invalid_request", "invalid item id")
		return
	}

	db := database.Get()
	var item models.ProcessedLine
	if err := db.Preload("Movie").Preload("TVShow").First(&item, uint(id)).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			respondError(c, http.StatusNotFound, "not_found", "item not found")
			return
		}
		respondError(c, http.StatusInternalServerError, "database_error", fmt.Sprintf("failed to fetch item: %v", err))
		return
	}

	var req OverrideItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "invalid_request", fmt.Sprintf("invalid override payload: %v", err))
		return
	}

	var season, episode *int
	now := time.Now()

	if req.Type == "movie" {
		details, err := s.tmdbClient.GetMovieDetails(req.TMDBID)
		if err != nil {
			respondError(c, http.StatusInternalServerError, "override_failed", fmt.Sprintf("failed to fetch TMDB movie details: %v", err))
			return
		}

		externalIDs, _ := s.tmdbClient.GetMovieExternalIDs(req.TMDBID)

		var movie models.Movie
		tmdbYear := tmdb.ExtractYear(details.ReleaseDate)
		genres := tmdb.FormatGenres(details.Genres)

		var tvdbID *int
		var imdbID *string
		if externalIDs != nil {
			tvdbID = externalIDs.TVDBID
			imdbID = externalIDs.IMDBID
		}

		attrs := models.Movie{
			TMDBID:     details.ID,
			TVDBID:     tvdbID,
			TMDBTitle:  details.Title,
			TMDBYear:   tmdbYear,
			TMDBGenres: &genres,
			Duration:   details.Runtime,
			PosterPath: details.PosterPath,
			Overview:   &details.Overview,
			IMDBID:     imdbID,
		}

		if err := db.Where("tmdb_id = ? AND tmdb_year = ?", details.ID, tmdbYear).Attrs(attrs).FirstOrCreate(&movie).Error; err != nil {
			respondError(c, http.StatusInternalServerError, "override_failed", fmt.Sprintf("failed to save movie details: %v", err))
			return
		}

		if externalIDs != nil && externalIDs.TVDBID != nil && movie.TVDBID == nil {
			movie.TVDBID = externalIDs.TVDBID
			db.Save(&movie)
		}

		item.ContentType = models.ContentTypeMovies
		item.MovieID = &movie.ID
		item.TVShowID = nil
		item.ChannelID = nil
		item.UncategorizedID = nil
		item.Movie = &movie
		item.TVShow = nil
	} else {
		if req.Season != nil {
			season = req.Season
		}
		if req.Episode != nil {
			episode = req.Episode
		}
		if season == nil || episode == nil {
			cl := classifier.New()
			extractedSeason, extractedEpisode := cl.ExtractSeasonEpisode(item.TvgName)
			if season == nil {
				season = extractedSeason
			}
			if episode == nil {
				episode = extractedEpisode
			}
		}

		details, err := s.tmdbClient.GetTVShowDetails(req.TMDBID)
		if err != nil {
			respondError(c, http.StatusInternalServerError, "override_failed", fmt.Sprintf("failed to fetch TMDB TV show details: %v", err))
			return
		}

		externalIDs, _ := s.tmdbClient.GetTVShowExternalIDs(req.TMDBID)

		var tvshow models.TVShow
		tmdbYear := tmdb.ExtractYear(details.FirstAirDate)
		genres := tmdb.FormatGenres(details.Genres)

		var tvdbID *int
		var imdbID *string
		if externalIDs != nil {
			tvdbID = externalIDs.TVDBID
			imdbID = externalIDs.IMDBID
		}

		attrs := models.TVShow{
			TMDBID:     details.ID,
			TVDBID:     tvdbID,
			TMDBTitle:  details.Name,
			TMDBYear:   tmdbYear,
			TMDBGenres: &genres,
			Season:     season,
			Episode:    episode,
			PosterPath: details.PosterPath,
			Overview:   &details.Overview,
			IMDBID:     imdbID,
		}

		query := db.Where("tmdb_id = ?", details.ID)
		if season != nil {
			query = query.Where("season = ?", *season)
		} else {
			query = query.Where("season IS NULL")
		}
		if episode != nil {
			query = query.Where("episode = ?", *episode)
		} else {
			query = query.Where("episode IS NULL")
		}

		if err := query.Attrs(attrs).FirstOrCreate(&tvshow).Error; err != nil {
			respondError(c, http.StatusInternalServerError, "override_failed", fmt.Sprintf("failed to save TV show details: %v", err))
			return
		}

		if externalIDs != nil && externalIDs.TVDBID != nil && tvshow.TVDBID == nil {
			tvshow.TVDBID = externalIDs.TVDBID
			db.Save(&tvshow)
		}

		item.ContentType = models.ContentTypeTVShows
		item.TVShowID = &tvshow.ID
		item.MovieID = nil
		item.ChannelID = nil
		item.UncategorizedID = nil
		item.TVShow = &tvshow
		item.Movie = nil
	}

	// Persist the learned mapping for future automatic imports
	var existingMapping models.ManualMapping
	if err := db.Where("tvg_name = ? AND group_title = ?", item.TvgName, item.GroupTitle).First(&existingMapping).Error; err == nil {
		existingMapping.ContentType = item.ContentType
		existingMapping.TMDBID = req.TMDBID
		existingMapping.Season = season
		existingMapping.Episode = episode
		existingMapping.UpdatedAt = now
		db.Save(&existingMapping)
	} else {
		mapping := models.ManualMapping{
			TvgName:     item.TvgName,
			GroupTitle:  item.GroupTitle,
			ContentType: item.ContentType,
			TMDBID:      req.TMDBID,
			Season:      season,
			Episode:     episode,
			CreatedAt:   now,
			UpdatedAt:   now,
		}
		db.Create(&mapping)
	}

	overrideBy := "manual"
	item.OverrideBy = &overrideBy
	item.OverrideAt = &now

	if err := db.Select("ContentType", "MovieID", "TVShowID", "ChannelID", "UncategorizedID", "OverrideBy", "OverrideAt").Save(&item).Error; err != nil {
		respondError(c, http.StatusInternalServerError, "override_failed", fmt.Sprintf("failed to save override association: %v", err))
		return
	}

	c.JSON(http.StatusOK, toItemResponse(item))
}
