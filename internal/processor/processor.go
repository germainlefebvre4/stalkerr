package processor

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/glefebvre/stalkeer/internal/classifier"
	"github.com/glefebvre/stalkeer/internal/database"
	"github.com/glefebvre/stalkeer/internal/external/tmdb"
	"github.com/glefebvre/stalkeer/internal/filter"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/models"
	"github.com/glefebvre/stalkeer/internal/parser"
	"github.com/glefebvre/stalkeer/internal/settings"
	"gorm.io/gorm"
)

// ProcessOptions holds configuration for processing
type ProcessOptions struct {
	Force            bool
	Limit            int
	BatchSize        int
	ProgressInterval int
	SkipTMDB         bool
	TMDBLanguage     string
}

// Statistics holds processing statistics
type Statistics struct {
	TotalLines             int
	Processed              int
	DuplicatesFound        int
	FilteredOut            int
	Errors                 int
	Movies                 int
	TVShows                int
	Channels               int
	Uncategorized          int
	NewItems               int
	GroupTitles            map[string]struct{}
	TMDBMatched            int
	TMDBNotFound           int
	TMDBErrors             int
	MetadataBackfilled     int
	MetadataBackfillErrors int
	Duration               time.Duration
	ErrorMessages          []string
}

// Processor handles M3U playlist processing
type Processor struct {
	filePath   string
	sourceName string
	parser     *parser.Parser
	classifier *classifier.Classifier
	filter     *filter.Manager
	tmdbClient *tmdb.Client
	logger     *logger.Logger
	db         *gorm.DB
}

// NewProcessor creates a new processor instance for the given source name
func NewProcessor(filePath, sourceName string) (*Processor, error) {
	log := logger.AppLogger()

	db := database.Get()
	if db == nil {
		return nil, fmt.Errorf("database not initialized")
	}

	p := parser.NewParserWithLogger(filePath, sourceName, log)
	c := classifier.New()
	f := filter.NewManager()

	// Load filters from config and database
	if err := f.LoadAll(); err != nil {
		log.WithFields(map[string]interface{}{
			"error": err,
		}).Warn("failed to load filters, continuing without filters")
	}
	// Initialize TMDB client if enabled
	var tmdbClient *tmdb.Client
	cfg := settings.Effective()
	if cfg.TMDB.Enabled && cfg.TMDB.APIKey != "" {
		tmdbClient = tmdb.NewClient(tmdb.Config{
			APIKey:            cfg.TMDB.APIKey,
			Language:          cfg.TMDB.Language,
			RequestsPerSecond: cfg.TMDB.RequestsPerSecond,
		})
		log.Info("TMDB client initialized")
	} else {
		log.Warn("TMDB integration disabled or API key not configured")
	}

	return &Processor{
		filePath:   filePath,
		sourceName: sourceName,
		parser:     p,
		classifier: c,
		filter:     f,
		tmdbClient: tmdbClient,
		logger:     log,
		db:         db,
	}, nil
}

// Process parses and processes the M3U file
func (p *Processor) Process(opts ProcessOptions) (*Statistics, error) {
	startTime := time.Now()

	stats := &Statistics{
		ErrorMessages: make([]string, 0),
		GroupTitles:   make(map[string]struct{}),
	}

	p.logger.WithFields(map[string]interface{}{
		"file":  p.filePath,
		"limit": opts.Limit,
		"force": opts.Force,
	}).Info("starting M3U processing")

	// Create processing log entry
	logEntry := &models.ProcessingLog{
		Action:    "process_m3u",
		Status:    "in_progress",
		StartedAt: time.Now(),
	}
	if err := p.db.Create(logEntry).Error; err != nil {
		return nil, fmt.Errorf("failed to create processing log: %w", err)
	}

	// Parse the M3U file
	lines, err := p.parser.Parse()
	if err != nil {
		p.updateProcessingLog(logEntry, "failed", stats, err.Error())
		return nil, fmt.Errorf("failed to parse M3U file: %w", err)
	}

	stats.TotalLines = len(lines)

	// Process entries in batches
	if opts.BatchSize <= 0 {
		opts.BatchSize = 100
	}
	if opts.ProgressInterval <= 0 {
		opts.ProgressInterval = 1000
	}

	batch := make([]*models.ProcessedLine, 0, opts.BatchSize)
	processed := 0

	for i, line := range lines {
		// Check limit
		if opts.Limit > 0 && processed >= opts.Limit {
			p.logger.Info(fmt.Sprintf("reached processing limit of %d entries", opts.Limit))
			break
		}

		// Check for duplicate
		if !opts.Force {
			exists, err := p.checkDuplicate(line.SourceName, line.LineHash)
			if err != nil {
				stats.Errors++
				errMsg := fmt.Sprintf("error checking duplicate for line %d: %v", i+1, err)
				stats.ErrorMessages = append(stats.ErrorMessages, errMsg)
				continue
			}
			if exists {
				stats.DuplicatesFound++
				continue
			}
		}

		// Apply filters
		if !p.filter.ShouldProcess(line.GroupTitle, line.TvgName) {
			stats.FilteredOut++
			continue
		}

		// Classify content
		classification := p.classifier.Classify(line.TvgName, line.GroupTitle)

		// Set content type and create associations (with TMDB enrichment)
		if err := p.setContentType(&line, classification, &opts, stats); err != nil {
			stats.Errors++
			errMsg := fmt.Sprintf("error setting content type for line %d: %v", i+1, err)
			stats.ErrorMessages = append(stats.ErrorMessages, errMsg)
			continue
		}

		// Add to batch
		batch = append(batch, &line)

		// Process batch when full
		if len(batch) >= opts.BatchSize {
			if err := p.saveBatch(batch, stats, logEntry.ID); err != nil {
				stats.Errors++
				errMsg := fmt.Sprintf("error saving batch: %v", err)
				stats.ErrorMessages = append(stats.ErrorMessages, errMsg)
			}
			batch = batch[:0]
		}

		processed++

		// Show progress
		if processed%opts.ProgressInterval == 0 {
			p.logger.Info(fmt.Sprintf("processed %d/%d entries", processed, stats.TotalLines))
		}
	}

	// Process remaining entries in batch
	if len(batch) > 0 {
		if err := p.saveBatch(batch, stats, logEntry.ID); err != nil {
			stats.Errors++
			errMsg := fmt.Sprintf("error saving final batch: %v", err)
			stats.ErrorMessages = append(stats.ErrorMessages, errMsg)
		}
	}

	// Backfill rich TMDB metadata (poster, overview, external IDs) on legacy
	// records that predate this metadata being tracked. Silent and automatic;
	// gated by the same TMDB-enabled/SkipTMDB checks as the main enrichment flow.
	if !opts.SkipTMDB && p.tmdbClient != nil {
		backfillStats, err := BackfillRichMetadata(p.db, p.tmdbClient, p.logger)
		if err != nil {
			p.logger.WithFields(map[string]interface{}{
				"error": err,
			}).Warn("failed to backfill rich TMDB metadata")
		} else {
			stats.MetadataBackfilled = backfillStats.Updated
			stats.MetadataBackfillErrors = backfillStats.Errors
		}

		// Pre-fetch TMDB scores for the Suggestions page. Bounded, TMDB-only and
		// best effort: whatever happens here never changes the run's outcome.
		p.backfillRatings()
	}

	stats.Duration = time.Since(startTime)

	// Update processing log
	status := "success"
	var errorMsg *string
	if stats.Errors > 0 {
		status = "completed_with_errors"
		msg := fmt.Sprintf("%d errors occurred during processing", stats.Errors)
		errorMsg = &msg
	}
	p.updateProcessingLog(logEntry, status, stats, "")
	if errorMsg != nil {
		logEntry.ErrorMessage = errorMsg
		p.db.Save(logEntry)
	}

	p.logger.WithFields(map[string]interface{}{
		"processed":        stats.Processed,
		"duplicates":       stats.DuplicatesFound,
		"filtered":         stats.FilteredOut,
		"errors":           stats.Errors,
		"duration_seconds": stats.Duration.Seconds(),
	}).Info("processing completed")

	return stats, nil
}

// checkDuplicate checks if a line with the given source name and hash already exists
func (p *Processor) checkDuplicate(sourceName, lineHash string) (bool, error) {
	var count int64
	err := p.db.Model(&models.ProcessedLine{}).Where("source_name = ? AND line_hash = ?", sourceName, lineHash).Count(&count).Error
	return count > 0, err
}

// setContentType sets the content type and creates necessary associations with TMDB enrichment
func (p *Processor) setContentType(line *models.ProcessedLine, classification classifier.Classification, opts *ProcessOptions, stats *Statistics) error {
	// Persist resolution detected by the classifier
	line.Resolution = classification.Resolution

	// Persist language detected from the M3U entry's title or group
	line.Language = detectLanguage(line.TvgName, line.GroupTitle)

	// Persist the Québec French variant, independent of the language marker
	line.FrenchVariant = detectFrenchVariant(line.TvgName, line.GroupTitle)

	// Determine language for TMDB
	language := opts.TMDBLanguage
	if language == "" {
		cfg := settings.Effective()
		language = cfg.TMDB.Language
		if language == "" {
			language = "en-US"
		}
	}

	// 1. Check for manual mappings first to bypass standard processing & TMDB search entirely
	if p.db != nil {
		var mapping models.ManualMapping
		if err := p.db.Where("tvg_name = ? AND group_title = ?", line.TvgName, line.GroupTitle).First(&mapping).Error; err == nil {
			line.ContentType = mapping.ContentType

			if !opts.SkipTMDB && p.tmdbClient != nil {
				if mapping.ContentType == models.ContentTypeMovies {
					if err := p.enrichMovieWithTMDBID(line, mapping.TMDBID, language, stats); err != nil {
						p.logger.WithFields(map[string]interface{}{
							"title":   line.TvgName,
							"tmdb_id": mapping.TMDBID,
							"error":   err,
						}).Warn("failed to enrich movie with TMDB using manual mapping ID")
					}
				} else if mapping.ContentType == models.ContentTypeTVShows {
					if err := p.enrichTVShowWithTMDBID(line, mapping.TMDBID, mapping.Season, mapping.Episode, language, stats); err != nil {
						p.logger.WithFields(map[string]interface{}{
							"title":   line.TvgName,
							"tmdb_id": mapping.TMDBID,
							"error":   err,
						}).Warn("failed to enrich TV show with TMDB using manual mapping ID")
					}
				}
			}
			return nil
		}
	}

	switch classification.ContentType {
	case classifier.ContentTypeMovie:
		line.ContentType = models.ContentTypeMovies

		// Try to enrich with TMDB if enabled
		if !opts.SkipTMDB && p.tmdbClient != nil {
			if err := p.enrichMovie(line, language, stats); err != nil {
				// Log error but don't fail the processing
				p.logger.WithFields(map[string]interface{}{
					"title": line.TvgName,
					"group": line.GroupTitle,
					"error": err,
				}).Warn("failed to enrich movie with TMDB")
			}
		}
		return nil

	case classifier.ContentTypeSeries:
		line.ContentType = models.ContentTypeTVShows

		// Try to enrich with TMDB if enabled
		if !opts.SkipTMDB && p.tmdbClient != nil {
			if err := p.enrichTVShow(line, classification, language, stats); err != nil {
				// Log error but don't fail the processing
				p.logger.WithFields(map[string]interface{}{
					"title": line.TvgName,
					"error": err,
				}).Warn("failed to enrich TV show with TMDB")
			}
		}
		return nil

	default:
		line.ContentType = models.ContentTypeUncategorized
		return nil
	}
}

// enrichMovie fetches movie data from TMDB and creates/updates Movie association
func (p *Processor) enrichMovie(line *models.ProcessedLine, language string, stats *Statistics) error {
	// Extract title and year from tvg-name
	title, year := p.extractTitleAndYear(line.TvgName)

	// Search TMDB
	result, err := p.tmdbClient.SearchMovie(title, year)
	if err != nil {
		stats.TMDBNotFound++
		return err
	}

	return p.enrichMovieWithTMDBID(line, result.ID, language, stats)
}

// enrichMovieWithTMDBID fetches movie data from TMDB by ID and associates it with the ProcessedLine
func (p *Processor) enrichMovieWithTMDBID(line *models.ProcessedLine, tmdbID int, language string, stats *Statistics) error {
	// Get detailed information
	details, err := p.tmdbClient.GetMovieDetails(tmdbID)
	if err != nil {
		stats.TMDBErrors++
		return err
	}

	// Get external IDs (including TVDB ID)
	externalIDs, err := p.tmdbClient.GetMovieExternalIDs(tmdbID)
	if err != nil {
		// Log warning but don't fail - external IDs are optional
		p.logger.WithFields(map[string]interface{}{
			"tmdb_id": tmdbID,
			"error":   err,
		}).Warn("Failed to fetch movie external IDs")
	}

	// Create or find existing movie (atomic upsert to prevent duplicate key on concurrent inserts)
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
	if result := p.db.Where("tmdb_id = ? AND tmdb_year = ?", details.ID, tmdbYear).
		Attrs(attrs).
		FirstOrCreate(&movie); result.Error != nil {
		stats.TMDBErrors++
		return fmt.Errorf("failed to upsert movie: %w", result.Error)
	}

	// Update TVDB ID if it's missing on an existing record
	if externalIDs != nil && externalIDs.TVDBID != nil && movie.TVDBID == nil {
		movie.TVDBID = externalIDs.TVDBID
		if err := p.db.Save(&movie).Error; err != nil {
			p.logger.WithFields(map[string]interface{}{
				"movie_id": movie.ID,
				"error":    err,
			}).Warn("Failed to update movie with TVDB ID")
		}
	}

	// Associate with processed line
	line.MovieID = &movie.ID
	stats.TMDBMatched++

	return nil
}

// enrichTVShow fetches TV show data from TMDB and creates/updates TVShow association
func (p *Processor) enrichTVShow(line *models.ProcessedLine, classification classifier.Classification, language string, stats *Statistics) error {
	// Extract title from tvg-name (remove season/episode info)
	title := p.cleanTVShowTitle(line.TvgName)

	// Search TMDB
	result, err := p.tmdbClient.SearchTVShow(title)
	if err != nil {
		stats.TMDBNotFound++
		return err
	}

	return p.enrichTVShowWithTMDBID(line, result.ID, classification.Season, classification.Episode, language, stats)
}

// enrichTVShowWithTMDBID fetches TV show data from TMDB by ID and associates it with the ProcessedLine
func (p *Processor) enrichTVShowWithTMDBID(line *models.ProcessedLine, tmdbID int, season, episode *int, language string, stats *Statistics) error {
	// Get detailed information
	details, err := p.tmdbClient.GetTVShowDetails(tmdbID)
	if err != nil {
		stats.TMDBErrors++
		return err
	}

	// Get external IDs (including TVDB ID)
	externalIDs, err := p.tmdbClient.GetTVShowExternalIDs(tmdbID)
	if err != nil {
		// Log warning but don't fail - external IDs are optional
		p.logger.WithFields(map[string]interface{}{
			"tmdb_id": tmdbID,
			"error":   err,
		}).Warn("Failed to fetch TV show external IDs")
	}

	// Create or find existing TV show (atomic upsert to prevent duplicate key on concurrent inserts)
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

	query := p.db.Where("tmdb_id = ?", details.ID)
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

	if result := query.Attrs(attrs).FirstOrCreate(&tvshow); result.Error != nil {
		stats.TMDBErrors++
		return fmt.Errorf("failed to upsert TV show: %w", result.Error)
	}

	// Update TVDB ID if it's missing on an existing record
	if externalIDs != nil && externalIDs.TVDBID != nil && tvshow.TVDBID == nil {
		tvshow.TVDBID = externalIDs.TVDBID
		if err := p.db.Save(&tvshow).Error; err != nil {
			p.logger.WithFields(map[string]interface{}{
				"tvshow_id": tvshow.ID,
				"error":     err,
			}).Warn("Failed to update TV show with TVDB ID")
		}
	}

	// Associate with processed line
	line.TVShowID = &tvshow.ID
	stats.TMDBMatched++

	return nil
}

// qualitySuffixRe matches quality/language tokens at the end of a title,
// e.g. "Movie SD", "Movie HD MULTI", "Movie FHD VOSTFR".
var qualitySuffixRe = regexp.MustCompile(`(?i)\s+(?:SD|FHD|UHD|HD|4K|MULTI|VOSTFR|VF)(?:\s+.*)?$`)

// languageTokenRe matches the same VF/MULTI/VOSTFR language markers recognized
// by qualitySuffixRe, in either their trailing form ("Movie HD VF") or
// parenthesized form ("Show (VF)"), so language detection shares a single
// source of truth for the token list instead of a second, drifting regex.
var languageTokenRe = regexp.MustCompile(`(?i)\b(VF|MULTI|VOSTFR)\b`)

// frenchVariantTokenRe matches the Québec French variant marker (VFQ),
// detected independently of languageTokenRe since a title can carry both
// (e.g. "Multi.Vfq.720P").
var frenchVariantTokenRe = regexp.MustCompile(`(?i)\bVFQ\b`)

// detectLanguage extracts the language marker (VF, MULTI, or VOSTFR), if any,
// from an M3U entry's title or group title. Returns nil when no marker is found.
func detectLanguage(tvgName, groupTitle string) *string {
	if m := languageTokenRe.FindStringSubmatch(tvgName); m != nil {
		lang := strings.ToUpper(m[1])
		return &lang
	}
	if m := languageTokenRe.FindStringSubmatch(groupTitle); m != nil {
		lang := strings.ToUpper(m[1])
		return &lang
	}
	return nil
}

// detectFrenchVariant extracts the Québec French variant marker (VFQ), if
// any, from an M3U entry's title or group title. Independent of
// detectLanguage's VF/MULTI/VOSTFR matching, so both can be set at once.
// Returns nil when no marker is found.
func detectFrenchVariant(tvgName, groupTitle string) *string {
	if frenchVariantTokenRe.MatchString(tvgName) {
		variant := "VFQ"
		return &variant
	}
	if frenchVariantTokenRe.MatchString(groupTitle) {
		variant := "VFQ"
		return &variant
	}
	return nil
}

// yearDashRe matches a year in the "Titre - YYYY" format at the end of a title,
// e.g. "Super Dark Times - 2017". Requires a 19xx or 20xx year to avoid false positives.
var yearDashRe = regexp.MustCompile(`\s*-\s*((?:19|20)\d{2})$`)

// extractTitleAndYear extracts title and optional year from a string.
// It first strips quality/language suffixes (SD, HD, FHD, UHD, 4K, MULTI, VOSTFR, VF),
// then attempts year extraction from "(YYYY)" and "- YYYY" formats.
func (p *Processor) extractTitleAndYear(title string) (string, *int) {
	// Strip quality/language suffixes first
	clean := qualitySuffixRe.ReplaceAllString(title, "")
	clean = strings.TrimSpace(clean)

	// Try "(YYYY)" format: "Movie Title (2024)"
	if strings.Contains(clean, "(") {
		parts := strings.Split(clean, "(")
		cleanTitle := strings.TrimSpace(parts[0])

		for i := 1; i < len(parts); i++ {
			if strings.Contains(parts[i], ")") {
				yearStr := strings.TrimSuffix(parts[i], ")")
				var year int
				if _, err := fmt.Sscanf(yearStr, "%d", &year); err == nil && year >= 1900 && year <= 2100 {
					return cleanTitle, &year
				}
			}
		}
		return cleanTitle, nil
	}

	// Try "Titre - YYYY" format: "Super Dark Times - 2017"
	if m := yearDashRe.FindStringSubmatch(clean); m != nil {
		var year int
		if _, err := fmt.Sscanf(m[1], "%d", &year); err == nil && year >= 1900 && year <= 2100 {
			cleanTitle := strings.TrimSpace(yearDashRe.ReplaceAllString(clean, ""))
			return cleanTitle, &year
		}
	}

	return clean, nil
}

// cleanTVShowTitle removes season/episode markers and quality tags from title
func (p *Processor) cleanTVShowTitle(title string) string {
	// Remove common patterns like "S01 E01", "S01E01", quality tags, etc.
	patterns := []string{
		`\s+S\d{2}\s*E\d{2}`,                                 // S01 E01
		`\s+S\d{2}E\d{2}`,                                    // S01E01
		`\s+\d{1,2}x\d{1,2}`,                                 // 1x01
		`\s+\(\d{4}\)`,                                       // (2024)
		`\s+\(.*?(HD|SD|4K|1080p|720p|480p).*?\)`,            // Quality tags
		`\s+(HD|FHD|UHD|4K|1080p|720p|480p|SD|SDTV|HDTV).*$`, // Quality suffixes
		`\s+\(MULTI\)`,                                       // Language tags
		`\s+\(VOSTFR\)`,
		`\s+\(VF\)`,
	}

	cleanTitle := title
	for _, pattern := range patterns {
		re := regexp.MustCompile(pattern)
		cleanTitle = re.ReplaceAllString(cleanTitle, "")
	}

	return strings.TrimSpace(cleanTitle)
}

// saveBatch saves a batch of processed lines to the database, attributing
// each line to the given processing run.
func (p *Processor) saveBatch(batch []*models.ProcessedLine, stats *Statistics, processingLogID uint) error {
	return p.db.Transaction(func(tx *gorm.DB) error {
		for _, line := range batch {
			// Set timestamps
			now := time.Now()
			line.ProcessedAt = now
			line.State = models.StateProcessed
			line.CreatedAt = now
			line.UpdatedAt = now
			line.ProcessingLogID = &processingLogID

			// Check if entry exists and handle based on force mode
			var existing models.ProcessedLine
			err := tx.Where("source_name = ? AND line_hash = ?", line.SourceName, line.LineHash).First(&existing).Error

			if err == nil {
				// Entry exists - update it
				line.ID = existing.ID
				line.CreatedAt = existing.CreatedAt
				if err := tx.Save(line).Error; err != nil {
					return fmt.Errorf("failed to update processed line: %w", err)
				}
			} else if err == gorm.ErrRecordNotFound {
				// Entry doesn't exist - create it
				if err := tx.Create(line).Error; err != nil {
					return fmt.Errorf("failed to create processed line: %w", err)
				}
				stats.NewItems++
			} else {
				return fmt.Errorf("failed to check for existing line: %w", err)
			}

			// Update statistics
			stats.Processed++
			switch line.ContentType {
			case models.ContentTypeMovies:
				stats.Movies++
			case models.ContentTypeTVShows:
				stats.TVShows++
			case models.ContentTypeChannels:
				stats.Channels++
			case models.ContentTypeUncategorized:
				stats.Uncategorized++
			}
			if line.GroupTitle != "" {
				stats.GroupTitles[line.GroupTitle] = struct{}{}
			}
		}
		return nil
	})
}

// updateProcessingLog updates the processing log entry with final statistics
func (p *Processor) updateProcessingLog(logEntry *models.ProcessingLog, status string, stats *Statistics, errorMsg string) {
	now := time.Now()
	logEntry.Status = status
	logEntry.ItemCount = stats.Processed
	logEntry.CompletedAt = &now
	if errorMsg != "" {
		logEntry.ErrorMessage = &errorMsg
	}

	movies := stats.Movies
	tvShows := stats.TVShows
	newItems := stats.NewItems
	tmdbMatched := stats.TMDBMatched
	tmdbUnmatched := stats.TMDBNotFound
	logEntry.MoviesCount = &movies
	logEntry.TVShowsCount = &tvShows
	logEntry.NewItemsCount = &newItems
	logEntry.TMDBMatchedCount = &tmdbMatched
	logEntry.TMDBUnmatchedCount = &tmdbUnmatched

	metadataBackfilled := stats.MetadataBackfilled
	metadataBackfillErrors := stats.MetadataBackfillErrors
	logEntry.MetadataBackfilledCount = &metadataBackfilled
	logEntry.MetadataBackfillErrorsCount = &metadataBackfillErrors

	groupTitles := make([]string, 0, len(stats.GroupTitles))
	for title := range stats.GroupTitles {
		groupTitles = append(groupTitles, title)
	}
	sort.Strings(groupTitles)
	logEntry.GroupTitles = groupTitles

	p.db.Save(logEntry)
}

// computeLineHash generates a SHA-256 hash for a line
func computeLineHash(content string) string {
	hash := sha256.Sum256([]byte(content))
	return hex.EncodeToString(hash[:])
}
