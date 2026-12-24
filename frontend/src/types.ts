export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
  total_pages: number;
}

export interface DownloadsPage extends PaginatedResponse<DownloadEnriched> {
  cancelled_hidden?: number;
}

export interface MovieResponse {
  id: number;
  tmdb_id: number;
  tmdb_title: string;
  tmdb_year: number;
  genres?: string;
  duration?: number;
  poster_path?: string;
  overview?: string;
  imdb_id?: string;
  tvdb_id?: number;
}

export interface TVShowResponse {
  id: number;
  tmdb_id: number;
  tmdb_title: string;
  tmdb_year: number;
  genres?: string;
  season?: number;
  episode?: number;
  poster_path?: string;
  overview?: string;
  imdb_id?: string;
  tvdb_id?: number;
}

export interface PlaylistItem {
  id: number;
  tvg_name: string;
  group_title: string;
  content_type: 'movies' | 'tvshows' | 'channels' | 'uncategorized';
  state: string;
  movie?: MovieResponse;
  tvshow?: TVShowResponse;
  override_by?: string;
  override_at?: string;
  line_content: string;
  line_url?: string;
  line_hash: string;
  line_number: number;
  processing_log_id?: number;
  created_at: string;
  downloaded_at: string | null;
}

/** What presents a title in a detail panel. Its id, when known, fetches ratings. */
export type HeroWork = Pick<PlaylistItem, 'content_type' | 'movie' | 'tvshow'> & { id?: number };

export interface MediaGroupItem {
  type: 'movie' | 'tvshow' | 'unmatched_movies' | 'unmatched_tvshows';
  movie_id?: number;
  tmdb_id?: number;
  title?: string;
  year?: number;
  season_start?: number;
  season_end?: number;
  latest_activity: string;
  latest_processing_log_id?: number;
  poster_path?: string;
  // Items of the group's latest run (or whole history without run attribution)
  // and their count per pipeline state; zero entries are omitted.
  item_count?: number;
  state_counts?: Record<string, number>;
}

export interface ProcessingLog {
  id: number;
  action: string;
  item_count: number;
  status: 'success' | 'failed' | 'in_progress';
  started_at: string;
  completed_at?: string;
  error_message?: string;
  movies_count?: number;
  tv_shows_count?: number;
  new_items_count?: number;
  tmdb_matched_count?: number;
  tmdb_unmatched_count?: number;
  group_titles?: string[] | null;
}

export interface DownloadInfo {
  id: number;
  url: string;
  status: 'pending' | 'downloading' | 'paused' | 'completed' | 'failed' | 'retrying' | 'cancelled';
  download_path?: string;
  file_size?: number;
  bytes_downloaded?: number;
  total_bytes?: number;
  retry_count: number;
  error_message?: string;
  updated_at: string;
}

export interface DownloadEnriched {
  id: number;
  url: string;
  status: 'pending' | 'downloading' | 'paused' | 'completed' | 'failed' | 'retrying' | 'cancelled';
  download_path?: string;
  target_path?: string;
  staging_path?: string;
  file_size?: number;
  bytes_downloaded?: number;
  total_bytes?: number;
  retry_count: number;
  error_message?: string;
  updated_at: string;
  completed_at?: string;

  content?: {
    type: 'movies' | 'tvshows' | 'channels' | 'uncategorized';
    title: string;
    year?: number;
    resolution?: string;
    season?: number;
    episode?: number;
    genres?: string;
    duration?: number;
    item_id?: number;
    movie?: MovieResponse;
    tvshow?: TVShowResponse;
  };
  
  file_info?: {
    extension: string;
    folder_name: string;
    file_name: string;
    has_year_in_path: boolean;
    year_mismatch: boolean;
    detected_year?: number;
    detected_resolution?: string;
    is_valid_format: boolean;
  };

  rename_folder_name?: string;

  duplicate_siblings?: DuplicateSiblingInfo[];
}

export interface DuplicateSiblingInfo {
  download_info_id: number;
  download_path: string;
  completed_at?: string;
}

export type DuplicateOccurrenceOutcome = 'cancelled' | 'unchanged';

export interface ResolveDuplicateOccurrence {
  download_info_id: number;
  download_path: string;
  outcome: DuplicateOccurrenceOutcome;
}

export interface ResolveDuplicateResponse {
  occurrences: ResolveDuplicateOccurrence[];
}

export interface DuplicateCandidate {
  download_path: string;
  exists: boolean;
  size_bytes?: number;
  completed_at?: string;
  download_info_ids: number[];
  matches_library_name?: boolean;
  suggested: boolean;
}

export interface DuplicateCandidatesResponse {
  candidates: DuplicateCandidate[];
}

export type KeepDuplicateOutcome = 'kept' | 'deleted' | 'cancelled_file_missing';
export type KeepDuplicateRefresh = 'requested' | 'failed' | 'not_configured' | 'not_found_in_library';

export interface KeepDuplicateOccurrence {
  download_info_id: number;
  download_path: string;
  outcome: KeepDuplicateOutcome;
}

export interface KeepDuplicateResponse {
  occurrences: KeepDuplicateOccurrence[];
  refresh: KeepDuplicateRefresh;
}

export interface RenameDownloadResponse {
  status: string;
  new_path: string;
}

export type ResyncPathOutcome = 'corrected' | 'already_up_to_date' | 'not_managed_by_radarr_sonarr';

export interface ResyncPathResponse {
  status: ResyncPathOutcome;
  old_path?: string;
  new_path?: string;
}

export interface CancelDownloadResponse {
  status: string;
  download_id: number;
}

export interface ConfigPaths {
  movies_path: string;
  tvshows_path: string;
}

export interface StatsResponse {
  total_items: number;
  by_content_type: Record<string, number>;
  by_state: Record<string, number>;
}

export interface FilterConfig {
  id: number;
  name: string;
  attribute: string;
  include_patterns?: string;
  exclude_patterns?: string;
  is_runtime: boolean;
}

export interface FilterOriginEntry {
  attribute: string;
  include_patterns: string[];
  exclude_patterns: string[];
}

// What the shared FilterTestDrawer/FilterTestPanelBody are currently testing:
// either one attribute's patterns (the create dialog's in-progress values, or
// a card's origin/override patterns) or both attributes together ("Tester
// l'ensemble"). The drawer is open exactly when this is non-null; `label` is
// the contextual title the owning component computes for its own context.
export type FilterTestTarget =
  | { mode: 'single'; attribute: 'group_title' | 'tvg_name'; includePatterns: string; excludePatterns: string; label: string }
  | { mode: 'combined'; groupTitleInclude: string; groupTitleExclude: string; tvgNameInclude: string; tvgNameExclude: string; label: string };

// Dry-run testing of a (not necessarily saved) attribute/pattern combination
// against a source's latest downloaded archive. See filter-dry-run-test.
// `attributes` lists which of "group_title"/"tvg_name" are in scope (1 or 2
// entries); an attribute not listed imposes no filtering. `search_attribute`
// is required when both attributes are supplied and `search` is set.
export interface FilterDryRunRequest {
  source_name: string;
  attributes: string[];
  group_title_include_patterns?: string;
  group_title_exclude_patterns?: string;
  tvg_name_include_patterns?: string;
  tvg_name_exclude_patterns?: string;
  search?: string;
  search_attribute?: string;
}

export interface FilterDryRunValueCount {
  value: string;
  count: number;
}

// The aggregate-summary shape (no content search requested) for a
// single-attribute request. When no_archive is true, every other field is
// zero-valued.
export interface FilterDryRunSummaryResponse {
  no_archive: boolean;
  total_lines: number;
  matched_count: number;
  excluded_count: number;
  top_matched: FilterDryRunValueCount[];
  top_excluded: FilterDryRunValueCount[];
}

// The aggregate-summary shape for a combined (both attributes) request: a
// cause-ventilated breakdown plus each attribute's own top values. When
// no_archive is true, every other field is zero-valued.
export interface FilterDryRunCombinedSummaryResponse {
  no_archive: boolean;
  total_lines: number;
  kept_count: number;
  excluded_by_group_title_only: number;
  excluded_by_tvg_name_only: number;
  excluded_by_both: number;
  group_title_top_matched: FilterDryRunValueCount[];
  group_title_top_excluded: FilterDryRunValueCount[];
  tvg_name_top_matched: FilterDryRunValueCount[];
  tvg_name_top_excluded: FilterDryRunValueCount[];
}

// `matched` is populated in single-attribute mode; `verdict` is populated in
// combined mode ("kept" | "excluded_by_group_title" | "excluded_by_tvg_name"
// | "excluded_by_both").
export interface FilterDryRunResultLine {
  group_title: string;
  tvg_name: string;
  matched: boolean;
  verdict?: string;
}

// The content-search shape (a non-empty `search` was requested), shared by
// single-attribute and combined modes.
export interface FilterDryRunSearchResponse {
  no_archive: boolean;
  results: FilterDryRunResultLine[];
  truncated: boolean;
}

export interface OccurrenceResponse {
  id: number;
  resolution?: string;
  state: string;
}

export interface RadarrMovieListItem {
  radarr_id: number;
  title: string;
  year: number;
  monitored: boolean;
  file_state: FileState;
  matched: boolean;
  movie_id?: number;
  occurrence_count: number;
  poster_path?: string;
}

export interface SonarrSeriesListItem {
  sonarr_id: number;
  tvdb_id?: number;
  title: string;
  year: number;
  monitored: boolean;
  file_state: FileState;
  episode_file_count: number;
  episode_count: number;
  matched_count: number;
  monitored_count: number;
  occurrence_count: number;
  poster_path?: string;
}

export type MatchStatusFilter = '' | 'matched' | 'no_match';

// The Suivi filter: Radarr/Sonarr's own monitored flag. Multi-select, values
// combine as a logical OR (see radarr-sonarr-monitoring-api).
export type SuiviStatus = 'monitored' | 'unmonitored';
export type SuiviFilter = Set<SuiviStatus>;

// The Fichier axis: whether the file is on disk. Independent of Suivi.
// "partial" only ever applies to a series. As a filter, values combine as OR
// and an empty set means no restriction.
export type FileState = 'downloaded' | 'partial' | 'none';
export type FileFilter = Set<FileState>;

export interface RadarrMovieMatchesResponse {
  matched: boolean;
  movie?: MovieResponse;
  occurrences: OccurrenceResponse[];
}

export interface SonarrSeriesEpisodeItem {
  season: number;
  episode: number;
  monitored: boolean;
  file_state: FileState;
  matched: boolean;
  occurrences: OccurrenceResponse[];
}

export interface SonarrSeriesEpisodesResponse {
  tvshow?: TVShowResponse;
  episodes: SonarrSeriesEpisodeItem[];
}

export interface RadarrSonarrStats {
  radarr_monitored: number | null;
  radarr_matched: number | null;
  radarr_error?: string;
  sonarr_monitored: number | null;
  sonarr_matched: number | null;
  sonarr_error?: string;
}

export type ServiceStatusState = 'ok' | 'ko' | 'not_configured';

export interface ServiceStatus {
  status: ServiceStatusState;
  reason?: string;
}

export interface DiskUsageEntry {
  paths: string[];
  available?: number;
  free?: number;
  total?: number;
  used_pct?: number;
  unavailable?: boolean;
  reason?: string;
}

export interface SystemStatusResponse {
  database: ServiceStatus;
  radarr: ServiceStatus;
  sonarr: ServiceStatus;
  tmdb: ServiceStatus;
  disk: DiskUsageEntry[];
  version: string;
  commit: string;
  date: string;
}

export type IntegrationTestService = 'radarr' | 'sonarr' | 'jellyfin';

/** On-demand connectivity-test result: reuses ServiceStatus's status/reason shape (the endpoint only ever returns 'ok' or 'ko', never 'not_configured'). */
export type IntegrationTestResult = ServiceStatus;

export interface TMDBSearchResult {
  id: number;
  title: string;
  poster_path?: string;
  release_date?: string;
  overview?: string;
}

// Effective origin of a settings/M3U-source value: "interface" when a
// stored override applies, "config" when the file/env/default value does.
export type SettingsOrigin = 'interface' | 'config';

export interface SettingsField {
  key: string;
  value?: string | number | boolean;
  is_set?: boolean; // present only for sensitive fields, in place of value
  sensitive: boolean;
  origin: SettingsOrigin;
  restart_required: boolean;
}

export interface M3uSource {
  name: string;
  file_path: string;
  enabled: boolean;
  url: string;
  archive_dir: string;
  retention_count: number;
  max_file_size_mb: number;
  timeout_seconds: number;
  retry_attempts: number;
  auth_username: string;
  has_auth_password: boolean;
  is_runtime: boolean;
}

// auth_password omitted entirely (not just empty) means "keep the current
// effective password"; an explicit empty string clears it.
export interface M3uSourceInput {
  file_path: string;
  enabled: boolean;
  url: string;
  archive_dir: string;
  retention_count: number;
  max_file_size_mb: number;
  timeout_seconds: number;
  retry_attempts: number;
  auth_username: string;
  auth_password?: string;
}

// download-bandwidth-schedule: a weekly bandwidth schedule window.
export type ScheduleWindowAction = 'none' | 'throttle' | 'stop';

export interface ScheduleWindow {
  id: number;
  days_of_week: string[];
  start_time: string;
  end_time: string;
  action: ScheduleWindowAction;
}

export interface ScheduleWindowInput {
  days_of_week: string[];
  start_time: string;
  end_time: string;
  action: ScheduleWindowAction;
}

// adaptive-download-throttling: the currently effective download policy and
// which signal(s) are contributing to it.
export interface EffectivePolicy {
  action: ScheduleWindowAction;
  schedule_action: ScheduleWindowAction;
  jellyfin_action: ScheduleWindowAction;
}

/** One rating: integer percentage (0-100) and, when known, the votes behind it. */
export interface RatingScore {
  score: number;
  votes?: number;
}

export interface Tomatometer extends RatingScore {
  /** Server-side fresh/rotten flag (60% threshold). */
  fresh: boolean;
}

export interface RottenTomatoesRatings {
  tomatometer?: Tomatometer;
  popcornmeter?: RatingScore;
  /** Full Rotten Tomatoes URL, built by the server; absent unless known and safe. */
  url?: string;
}

/** Response of GET /api/v1/items/:id/ratings. Every score is optional. */
export interface ItemRatings {
  tmdb?: RatingScore;
  imdb?: RatingScore;
  rotten_tomatoes?: RottenTomatoesRatings;
  /** Informational only; the UI never surfaces it as an error. */
  rotten_tomatoes_status?: 'ok' | 'not_configured' | 'unavailable';
}

/** Media type filter of GET /api/v1/suggestions. */
export type SuggestionType = 'all' | 'movie' | 'tv';

/** Ordering mode of the ranked list: the strict ranking, or the weekly selection among the best. */
export type SuggestionMode = 'best' | 'discoveries';

/** A genre of the facet values, with the number of titles that have it. */
export interface GenreFacet {
  name: string;
  count: number;
}

/** A decade (1980 for 1980 to 1989) of the facet values, with the number of titles in it. */
export interface DecadeFacet {
  decade: number;
  count: number;
}

/**
 * Genre and decade values a request can filter by, for the requested media type.
 * The values do not depend on the genre, decade, recent or mode of the request.
 * A genre's count follows the requested decades and a decade's count the
 * requested genres, so it may be 0.
 */
export interface SuggestionsFacets {
  /** Sorted by name. */
  genres: GenreFacet[];
  /** Sorted from the most recent. */
  decades: DecadeFacet[];
}

/** One suggested title: its representative playlist item plus the TMDB score ranking it. */
export interface SuggestionEntry {
  item: PlaylistItem;
  media_type: 'movie' | 'tv';
  tmdb_id: number;
  /** TMDB user score as an integer percentage (0-100). */
  score: number;
  votes: number;
  /** Vote-weighted rating (0-10 scale) the list is ordered by. */
  weighted_rating: number;
}

/** Score coverage: eligible titles of the requested type that have a stored score. */
export interface SuggestionsCoverage {
  scored: number;
  eligible: number;
}

/** Whether a Radarr/Sonarr library was used to exclude titles already held. */
export type SuggestionsLibraryStatus = 'applied' | 'not_configured' | 'unavailable';

export interface SuggestionsLibrary {
  radarr: SuggestionsLibraryStatus;
  sonarr: SuggestionsLibraryStatus;
}

/** Response of GET /api/v1/suggestions. */
export interface SuggestionsPage extends PaginatedResponse<SuggestionEntry> {
  coverage: SuggestionsCoverage;
  /** Absent from servers that predate the Radarr/Sonarr exclusion. */
  library?: SuggestionsLibrary;
  /** Absent from servers that predate the genre and decade filters. */
  facets?: SuggestionsFacets;
}

/** One title the user dismissed ("Not interested"). Title and year are absent when it is no longer stored. */
export interface DismissedSuggestion {
  media_type: 'movie' | 'tv';
  tmdb_id: number;
  /** ISO 8601 time of the dismissal. */
  dismissed_at: string;
  title?: string;
  year?: number;
  poster_path?: string;
}

/** Response of GET /api/v1/suggestions/dismissals. */
export type DismissedSuggestionsPage = PaginatedResponse<DismissedSuggestion>;
