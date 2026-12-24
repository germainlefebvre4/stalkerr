package api

import (
	"time"

	"github.com/glefebvre/stalkeer/internal/models"
)

// ErrorResponse represents an error response
type ErrorResponse struct {
	Error   string `json:"error"`
	Message string `json:"message"`
}

// PaginatedResponse wraps paginated results with metadata
type PaginatedResponse struct {
	Data       interface{} `json:"data"`
	Total      int64       `json:"total"`
	Limit      int         `json:"limit"`
	Offset     int         `json:"offset"`
	TotalPages int         `json:"total_pages"`
}

// DownloadsListResponse is the paginated response of GET /api/v1/downloads.
// CancelledHidden counts the cancelled downloads excluded by status=active.
type DownloadsListResponse struct {
	PaginatedResponse
	CancelledHidden int64 `json:"cancelled_hidden"`
}

// SuggestionEntry is one suggested title of GET /api/v1/suggestions: the
// representative playlist item of the title (its most recently created
// `processed` line, in the usual item shape so a client can open the existing
// item details from it) with the TMDB score that ranks it.
type SuggestionEntry struct {
	Item      ItemResponse `json:"item"`
	MediaType string       `json:"media_type"`
	TMDBID    int          `json:"tmdb_id"`
	// Score is the TMDB user score as an integer percentage (0-100).
	Score int `json:"score"`
	// Votes is the number of TMDB votes behind Score.
	Votes int `json:"votes"`
	// WeightedRating is the vote-weighted rating (0-10 scale) the list is
	// ordered by.
	WeightedRating float64 `json:"weighted_rating"`
}

// SuggestionsCoverage tells how complete the ranking is: how many eligible
// titles of the requested media type have a stored TMDB score, out of how many
// are eligible. It does not depend on pagination, on `recent`, on the maximum
// size of the ranking nor on the Radarr/Sonarr exclusion.
type SuggestionsCoverage struct {
	Scored   int `json:"scored"`
	Eligible int `json:"eligible"`
}

// SuggestionsLibrary reports, per service, whether its library was used to
// exclude titles already held: "applied", "not_configured" or "unavailable".
type SuggestionsLibrary struct {
	Radarr string `json:"radarr"`
	Sonarr string `json:"sonarr"`
}

// DismissalResponse is the answer of POST /api/v1/suggestions/dismissals.
type DismissalResponse struct {
	MediaType   string    `json:"media_type"`
	TMDBID      int       `json:"tmdb_id"`
	DismissedAt time.Time `json:"dismissed_at"`
}

// DismissedSuggestion is one entry of GET /api/v1/suggestions/dismissals. Title,
// Year and PosterPath are omitted when the title is no longer stored.
type DismissedSuggestion struct {
	MediaType   string    `json:"media_type"`
	TMDBID      int       `json:"tmdb_id"`
	DismissedAt time.Time `json:"dismissed_at"`
	Title       string    `json:"title,omitempty"`
	Year        int       `json:"year,omitempty"`
	PosterPath  *string   `json:"poster_path,omitempty"`
}

// SuggestionsResponse is the paginated response of GET /api/v1/suggestions.
type SuggestionsResponse struct {
	PaginatedResponse
	Coverage SuggestionsCoverage `json:"coverage"`
	Library  SuggestionsLibrary  `json:"library"`
	Facets   SuggestionsFacets   `json:"facets"`
}

// GenreFacet is one genre of the facet values and the number of titles that
// have it. Name is the first spelling met in the ranking.
type GenreFacet struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// DecadeFacet is one decade (1980 for 1980 to 1989) of the facet values and the
// number of titles in it.
type DecadeFacet struct {
	Decade int `json:"decade"`
	Count  int `json:"count"`
}

// SuggestionsFacets are the genre and decade values a client can filter by, for
// the requested media type. They come from the stored data of the titles that
// remain after the library and dismissal exclusions. The values listed depend on
// no other parameter; a genre's count follows the requested decades and a
// decade's count the requested genres, so it may be 0. Genres are sorted by name
// and decades from the most recent; both lists are never null.
type SuggestionsFacets struct {
	Genres  []GenreFacet  `json:"genres"`
	Decades []DecadeFacet `json:"decades"`
}

// ItemResponse represents a processed line response
type ItemResponse struct {
	ID              uint                   `json:"id"`
	TvgName         string                 `json:"tvg_name"`
	GroupTitle      string                 `json:"group_title"`
	ContentType     models.ContentType     `json:"content_type"`
	State           models.ProcessingState `json:"state"`
	Season          *int                   `json:"season,omitempty"`
	Episode         *int                   `json:"episode,omitempty"`
	Resolution      *string                `json:"resolution,omitempty"`
	Movie           *MovieResponse         `json:"movie,omitempty"`
	TVShow          *TVShowResponse        `json:"tvshow,omitempty"`
	OverrideBy      *string                `json:"override_by,omitempty"`
	OverrideAt      *string                `json:"override_at,omitempty"`
	LineContent     string                 `json:"line_content"`
	LineURL         *string                `json:"line_url,omitempty"`
	LineHash        string                 `json:"line_hash"`
	SourceName      string                 `json:"source_name"`
	LineNumber      int                    `json:"line_number"`
	ProcessingLogID *uint                  `json:"processing_log_id,omitempty"`
	ProcessedAt     string                 `json:"processed_at"`
	DownloadedAt    *string                `json:"downloaded_at"`
	CreatedAt       string                 `json:"created_at"`
	UpdatedAt       string                 `json:"updated_at"`
}

// MovieResponse represents movie data
type MovieResponse struct {
	ID         uint    `json:"id"`
	TMDBID     int     `json:"tmdb_id"`
	TMDBTitle  string  `json:"tmdb_title"`
	TMDBYear   int     `json:"tmdb_year"`
	Genres     *string `json:"genres,omitempty"`
	Duration   *int    `json:"duration,omitempty"`
	PosterPath *string `json:"poster_path,omitempty"`
	Overview   *string `json:"overview,omitempty"`
	IMDBID     *string `json:"imdb_id,omitempty"`
	TVDBID     *int    `json:"tvdb_id,omitempty"`
}

// TVShowResponse represents TV show data
type TVShowResponse struct {
	ID         uint    `json:"id"`
	TMDBID     int     `json:"tmdb_id"`
	TMDBTitle  string  `json:"tmdb_title"`
	TMDBYear   int     `json:"tmdb_year"`
	Genres     *string `json:"genres,omitempty"`
	Season     *int    `json:"season,omitempty"`
	Episode    *int    `json:"episode,omitempty"`
	PosterPath *string `json:"poster_path,omitempty"`
	Overview   *string `json:"overview,omitempty"`
	IMDBID     *string `json:"imdb_id,omitempty"`
	TVDBID     *int    `json:"tvdb_id,omitempty"`
}

// ItemGroupResponse represents an aggregated movie/TV-show group entry in the
// grouped ("Films & Séries") playlist view.
type ItemGroupResponse struct {
	Type                  string  `json:"type"`
	MovieID               *uint   `json:"movie_id,omitempty"`
	TMDBID                *int    `json:"tmdb_id,omitempty"`
	Title                 *string `json:"title,omitempty"`
	Year                  *int    `json:"year,omitempty"`
	SeasonStart           *int    `json:"season_start,omitempty"`
	SeasonEnd             *int    `json:"season_end,omitempty"`
	LatestActivity        string  `json:"latest_activity"`
	LatestProcessingLogID *uint   `json:"latest_processing_log_id,omitempty"`
	// ItemCount and StateCounts cover the same items as the season range: the
	// group's latest processing run, or its whole history when no run is
	// attributed, after the active filters. StateCounts omits zero entries.
	ItemCount   int            `json:"item_count"`
	StateCounts map[string]int `json:"state_counts"`
	PosterPath  *string        `json:"poster_path,omitempty"`
}

// FilterResponse represents a filter configuration
type FilterResponse struct {
	ID              uint    `json:"id"`
	Name            string  `json:"name"`
	Attribute       string  `json:"attribute"`
	IncludePatterns *string `json:"include_patterns,omitempty"`
	ExcludePatterns *string `json:"exclude_patterns,omitempty"`
	IsRuntime       bool    `json:"is_runtime"`
	CreatedAt       string  `json:"created_at"`
	UpdatedAt       string  `json:"updated_at"`
}

// StatsResponse represents statistics
type StatsResponse struct {
	TotalItems          int64            `json:"total_items"`
	ByContentType       map[string]int64 `json:"by_content_type"`
	ByResolution        map[string]int64 `json:"by_resolution"`
	ByState             map[string]int64 `json:"by_state"`
	TopGroups           []GroupCount     `json:"top_groups"`
	ProcessingTimestamp string           `json:"processing_timestamp,omitempty"`
}

// GroupCount represents group count data
type GroupCount struct {
	GroupTitle string `json:"group_title"`
	Count      int64  `json:"count"`
}

// UpdateItemRequest represents update request for an item
type UpdateItemRequest struct {
	ContentType *models.ContentType `json:"content_type,omitempty"`
	Season      *int                `json:"season,omitempty"`
	Episode     *int                `json:"episode,omitempty"`
	Resolution  *string             `json:"resolution,omitempty"`
}

// CreateFilterRequest represents create filter request
type CreateFilterRequest struct {
	Name            string  `json:"name" binding:"required"`
	Attribute       string  `json:"attribute" binding:"required"`
	IncludePatterns *string `json:"include_patterns,omitempty"`
	ExcludePatterns *string `json:"exclude_patterns,omitempty"`
}

// UpdateFilterRequest represents update filter request
type UpdateFilterRequest struct {
	Name            *string `json:"name,omitempty"`
	Attribute       *string `json:"attribute,omitempty"`
	IncludePatterns *string `json:"include_patterns,omitempty"`
	ExcludePatterns *string `json:"exclude_patterns,omitempty"`
}

// FilterOriginEntry represents the config.yml-defined origin filter patterns
// for one attribute. See filter-override-policy's "Origin Filter
// Configuration Exposure" requirement.
type FilterOriginEntry struct {
	Attribute       string   `json:"attribute"`
	IncludePatterns []string `json:"include_patterns"`
	ExcludePatterns []string `json:"exclude_patterns"`
}

// FilterDryRunRequest is the request body for POST /api/v1/filters/dryrun: a
// caller-supplied (not necessarily saved) attribute/pattern combination to
// evaluate against a source's latest downloaded archive. Attributes lists
// which of "group_title"/"tvg_name" are in scope for this request (1 or 2
// entries); an attribute not listed imposes no filtering. The *Include/
// *Exclude fields are comma-separated strings, matching the shape the create
// dialog already edits, and are only meaningful for attributes present in
// Attributes. Search is optional; when non-empty it switches the response
// from the aggregate summary to the line-level content search, and
// SearchAttribute (required when Attributes has 2 entries) names which
// attribute the search substring is matched against.
type FilterDryRunRequest struct {
	SourceName        string   `json:"source_name" binding:"required"`
	Attributes        []string `json:"attributes" binding:"required"`
	GroupTitleInclude string   `json:"group_title_include_patterns"`
	GroupTitleExclude string   `json:"group_title_exclude_patterns"`
	TvgNameInclude    string   `json:"tvg_name_include_patterns"`
	TvgNameExclude    string   `json:"tvg_name_exclude_patterns"`
	Search            string   `json:"search"`
	SearchAttribute   string   `json:"search_attribute"`
}

// FilterDryRunValueCount is one distinct attribute value and how many
// archive lines carry it, used in the aggregate summary's top-value lists.
type FilterDryRunValueCount struct {
	Value string `json:"value"`
	Count int    `json:"count"`
}

// FilterDryRunSummaryResponse is the aggregate-summary result of a dry-run
// (no content search requested). When NoArchive is true, the source has no
// downloaded archive yet and every other field is zero-valued.
type FilterDryRunSummaryResponse struct {
	NoArchive     bool                     `json:"no_archive"`
	TotalLines    int                      `json:"total_lines"`
	MatchedCount  int                      `json:"matched_count"`
	ExcludedCount int                      `json:"excluded_count"`
	TopMatched    []FilterDryRunValueCount `json:"top_matched"`
	TopExcluded   []FilterDryRunValueCount `json:"top_excluded"`
}

// FilterDryRunCombinedSummaryResponse is the aggregate-summary result of a
// dry-run when patterns were supplied for both group_title and tvg_name: a
// cause-ventilated breakdown of why a line was excluded, plus each
// attribute's own top-20 matched/excluded values. When NoArchive is true,
// the source has no downloaded archive yet and every other field is
// zero-valued.
type FilterDryRunCombinedSummaryResponse struct {
	NoArchive                bool                     `json:"no_archive"`
	TotalLines               int                      `json:"total_lines"`
	KeptCount                int                      `json:"kept_count"`
	ExcludedByGroupTitleOnly int                      `json:"excluded_by_group_title_only"`
	ExcludedByTvgNameOnly    int                      `json:"excluded_by_tvg_name_only"`
	ExcludedByBoth           int                      `json:"excluded_by_both"`
	GroupTitleTopMatched     []FilterDryRunValueCount `json:"group_title_top_matched"`
	GroupTitleTopExcluded    []FilterDryRunValueCount `json:"group_title_top_excluded"`
	TvgNameTopMatched        []FilterDryRunValueCount `json:"tvg_name_top_matched"`
	TvgNameTopExcluded       []FilterDryRunValueCount `json:"tvg_name_top_excluded"`
}

// FilterDryRunResultLine is a single archive line returned by the dry-run
// content search, tagged with whether it would match or be excluded.
// Matched is populated in single-attribute mode; Verdict is populated in
// combined mode ("kept", "excluded_by_group_title", "excluded_by_tvg_name",
// or "excluded_by_both").
type FilterDryRunResultLine struct {
	GroupTitle string `json:"group_title"`
	TvgName    string `json:"tvg_name"`
	Matched    bool   `json:"matched"`
	Verdict    string `json:"verdict,omitempty"`
}

// FilterDryRunSearchResponse is the content-search result of a dry-run (a
// non-empty Search was requested). When NoArchive is true, the source has no
// downloaded archive yet and Results is empty. Truncated is set when more
// than 100 lines matched the search substring.
type FilterDryRunSearchResponse struct {
	NoArchive bool                     `json:"no_archive"`
	Results   []FilterDryRunResultLine `json:"results"`
	Truncated bool                     `json:"truncated"`
}

// OverrideItemRequest represents the payload to manually override a VOD item match
type OverrideItemRequest struct {
	TMDBID  int    `json:"tmdb_id" binding:"required"`
	Type    string `json:"type" binding:"required,oneof=movie tvshow"`
	Season  *int   `json:"season,omitempty"`
	Episode *int   `json:"episode,omitempty"`
}

// TMDBSearchResult represents a unified metadata entry returned by the backend proxy
type TMDBSearchResult struct {
	ID            int     `json:"id"`
	Title         string  `json:"title"`
	OriginalTitle string  `json:"original_title"`
	ReleaseDate   string  `json:"release_date"`
	Overview      string  `json:"overview"`
	PosterPath    *string `json:"poster_path"`
}

// rottenTomatoesOrigin is the fixed origin of every Rotten Tomatoes link the
// API returns. Upstream data only ever contributes a validated relative path.
const rottenTomatoesOrigin = "https://www.rottentomatoes.com"

// RatingScoreResponse is one rating: an integer percentage (0-100) and,
// when known, the number of votes or reviews behind it.
type RatingScoreResponse struct {
	Score int  `json:"score"`
	Votes *int `json:"votes,omitempty"`
}

// TomatometerResponse is the Rotten Tomatoes critics score; Fresh follows the
// 60% threshold.
type TomatometerResponse struct {
	Score int  `json:"score"`
	Votes *int `json:"votes,omitempty"`
	Fresh bool `json:"fresh"`
}

// RottenTomatoesResponse groups the Rotten Tomatoes scores of a title.
type RottenTomatoesResponse struct {
	Tomatometer  *TomatometerResponse `json:"tomatometer,omitempty"`
	Popcornmeter *RatingScoreResponse `json:"popcornmeter,omitempty"`
	URL          string               `json:"url,omitempty"`
}

// ItemRatingsResponse is the response of GET /api/v1/items/:id/ratings. Every
// score is omitted when unknown. RottenTomatoesStatus is informational
// ("ok", "not_configured" or "unavailable"); the UI does not surface it as an
// error.
type ItemRatingsResponse struct {
	TMDB                 *RatingScoreResponse    `json:"tmdb,omitempty"`
	IMDb                 *RatingScoreResponse    `json:"imdb,omitempty"`
	RottenTomatoes       *RottenTomatoesResponse `json:"rotten_tomatoes,omitempty"`
	RottenTomatoesStatus string                  `json:"rotten_tomatoes_status"`
}
