import { apiFetch } from './authSession';
import {
  PaginatedResponse,
  PlaylistItem,
  MediaGroupItem,
  ProcessingLog,
  DownloadsPage,
  ConfigPaths,
  StatsResponse,
  FilterConfig,
  FilterOriginEntry,
  FilterDryRunRequest,
  FilterDryRunSummaryResponse,
  FilterDryRunCombinedSummaryResponse,
  FilterDryRunSearchResponse,
  TMDBSearchResult,
  RenameDownloadResponse,
  ResyncPathResponse,
  CancelDownloadResponse,
  RadarrMovieListItem,
  SonarrSeriesListItem,
  RadarrMovieMatchesResponse,
  SonarrSeriesEpisodesResponse,
  RadarrSonarrStats,
  MatchStatusFilter,
  SuiviFilter,
  FileFilter,
  SystemStatusResponse,
  IntegrationTestService,
  IntegrationTestResult,
  SettingsField,
  M3uSource,
  M3uSourceInput,
  ScheduleWindow,
  ScheduleWindowInput,
  EffectivePolicy,
  ResolveDuplicateResponse,
  DuplicateCandidatesResponse,
  KeepDuplicateResponse,
  ItemRatings,
  SuggestionType,
  SuggestionMode,
  SuggestionsPage,
  DismissedSuggestion,
  DismissedSuggestionsPage
} from '../types';

export class ApiError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

async function throwApiError(res: Response): Promise<never> {
  const body = await res.json().catch(() => null);
  const code = body && typeof body.error === 'string' ? body.error : 'unknown_error';
  const message = body && typeof body.message === 'string' ? body.message : res.statusText;
  throw new ApiError(code, message);
}

export const api = {
  async getHealth(): Promise<{ status: string }> {
    const res = await apiFetch('/api/v1/health');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getStats(): Promise<StatsResponse> {
    const res = await apiFetch('/api/v1/stats');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getConfigPaths(): Promise<ConfigPaths> {
    const res = await apiFetch('/api/v1/config/paths');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getPlaylist(
    page: number,
    limit: number = 15,
    contentType?: 'all' | 'movies' | 'tvshows',
    stateFilter?: string,
    search?: string,
    searchName?: string,
    tmdbEnriched?: string,
    sort?: string,
    order?: string
  ): Promise<PaginatedResponse<PlaylistItem>> {
    let url = `/api/v1/items?limit=${limit}&offset=${(page - 1) * limit}`;
    if (contentType && contentType !== 'all') {
      url += `&content_type=${contentType}`;
    }
    if (stateFilter && stateFilter !== 'all') {
      url += `&state=${stateFilter}`;
    }
    if (search) {
      url += `&group_title=${encodeURIComponent(search)}`;
    }
    if (searchName) {
      url += `&tvg_name=${encodeURIComponent(searchName)}`;
    }
    if (tmdbEnriched && tmdbEnriched !== 'all') {
      url += `&tmdb_enriched=${tmdbEnriched}`;
    }
    if (sort) {
      url += `&sort=${encodeURIComponent(sort)}`;
    }
    if (order) {
      url += `&order=${encodeURIComponent(order)}`;
    }
    const res = await apiFetch(url);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getGroupedPlaylist(
    page: number,
    limit: number = 10,
    contentType?: 'all' | 'movies' | 'tvshows',
    stateFilter?: string,
    search?: string,
    searchName?: string,
    tmdbEnriched?: string
  ): Promise<PaginatedResponse<MediaGroupItem>> {
    let url = `/api/v1/items/grouped?limit=${limit}&offset=${(page - 1) * limit}`;
    if (contentType && contentType !== 'all') {
      url += `&content_type=${contentType}`;
    }
    if (stateFilter && stateFilter !== 'all') {
      url += `&state=${stateFilter}`;
    }
    if (search) {
      url += `&group_title=${encodeURIComponent(search)}`;
    }
    if (searchName) {
      url += `&tvg_name=${encodeURIComponent(searchName)}`;
    }
    if (tmdbEnriched && tmdbEnriched !== 'all') {
      url += `&tmdb_enriched=${tmdbEnriched}`;
    }
    const res = await apiFetch(url);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getGroupItems(
    group: Pick<MediaGroupItem, 'type' | 'movie_id' | 'tmdb_id' | 'latest_processing_log_id'>,
    page: number,
    limit: number = 10
  ): Promise<PaginatedResponse<PlaylistItem>> {
    let url = `/api/v1/items?limit=${limit}&offset=${(page - 1) * limit}`;
    switch (group.type) {
      case 'movie':
        url += `&movie_id=${group.movie_id}`;
        break;
      case 'tvshow':
        url += `&content_type=tvshows&tmdb_id=${group.tmdb_id}`;
        break;
      case 'unmatched_movies':
        url += '&content_type=movies&tmdb_enriched=no';
        break;
      case 'unmatched_tvshows':
        url += '&content_type=tvshows&tmdb_enriched=no';
        break;
    }
    if (group.latest_processing_log_id != null) {
      url += `&processing_log_id=${group.latest_processing_log_id}`;
    }
    const res = await apiFetch(url);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getRunItems(
    processingLogId: number,
    page: number,
    limit: number = 10
  ): Promise<PaginatedResponse<PlaylistItem>> {
    const url = `/api/v1/items?processing_log_id=${processingLogId}&limit=${limit}&offset=${(page - 1) * limit}`;
    const res = await apiFetch(url);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getLogs(limit: number = 20): Promise<PaginatedResponse<ProcessingLog>> {
    const res = await apiFetch(`/api/v1/processing-logs?limit=${limit}`);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getDownloads(
    limit: number = 20,
    status?: string,
    type?: string,
    problem?: string,
    offset: number = 0,
    search?: string
  ): Promise<DownloadsPage> {
    let url = `/api/v1/downloads?limit=${limit}&offset=${offset}`;
    if (status) url += `&status=${status}`;
    if (type) url += `&type=${type}`;
    if (problem) url += `&problem=${problem}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;
    const res = await apiFetch(url);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getFilters(): Promise<{ filters: FilterConfig[] }> {
    const res = await apiFetch('/api/v1/filters');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getFilterOrigin(): Promise<{ origin: FilterOriginEntry[] }> {
    const res = await apiFetch('/api/v1/filters/origin');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async resetPipeline(id: number, contentType: string): Promise<unknown> {
    const endpoint = contentType === 'movies'
      ? `/api/v1/movies/${id}/reset`
      : `/api/v1/tvshows/${id}/reset`;

    const res = await apiFetch(endpoint, { method: 'POST' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async searchTMDB(query: string, type: 'movie' | 'tvshow', year?: string): Promise<TMDBSearchResult[]> {
    const res = await apiFetch(`/api/v1/tmdb/search?query=${encodeURIComponent(query)}&type=${type}&year=${year || ''}`);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async forceOverride(
    id: number,
    payload: { tmdb_id: number; type: 'movie' | 'tvshow'; season: number | null; episode: number | null }
  ): Promise<unknown> {
    const res = await apiFetch(`/api/v1/items/${id}/override`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async moveFolder(id: number, type: 'movie' | 'tvshow', destDir: string): Promise<unknown> {
    const endpoint = type === 'movie'
      ? `/api/v1/movies/${id}/move`
      : `/api/v1/tvshows/${id}/move`;

    const res = await apiFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destination_parent_dir: destDir }),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async renameDownload(
    id: number,
    payload: { new_name: string; destination_parent_dir?: string }
  ): Promise<RenameDownloadResponse> {
    const res = await apiFetch(`/api/v1/downloads/${id}/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async resyncDownloadPath(id: number): Promise<ResyncPathResponse> {
    const res = await apiFetch(`/api/v1/downloads/${id}/resync-path`, { method: 'POST' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async cancelDownload(id: number): Promise<CancelDownloadResponse> {
    const res = await apiFetch(`/api/v1/downloads/${id}/cancel`, { method: 'POST' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async resolveDuplicateDownload(id: number): Promise<ResolveDuplicateResponse> {
    const res = await apiFetch(`/api/v1/downloads/${id}/resolve-duplicate`, { method: 'POST' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getDuplicateCandidates(id: number): Promise<DuplicateCandidatesResponse> {
    const res = await apiFetch(`/api/v1/downloads/${id}/duplicate-candidates`);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async keepDuplicateDownload(id: number): Promise<KeepDuplicateResponse> {
    const res = await apiFetch(`/api/v1/downloads/${id}/keep-duplicate`, { method: 'POST' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async createFilter(payload: {
    name: string;
    attribute: string;
    include_patterns?: string;
    exclude_patterns?: string;
  }): Promise<unknown> {
    const res = await apiFetch('/api/v1/filters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async deleteFilter(id: number): Promise<unknown> {
    const res = await apiFetch(`/api/v1/filters/${id}`, { method: 'DELETE' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async dryRunFilter(payload: FilterDryRunRequest): Promise<FilterDryRunSummaryResponse | FilterDryRunCombinedSummaryResponse | FilterDryRunSearchResponse> {
    const res = await apiFetch('/api/v1/filters/dryrun', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async forceDownload(id: number): Promise<{ status: string; processed_line_id: number }> {
    const res = await apiFetch(`/api/v1/items/${id}/force-download`, { method: 'POST' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async listRadarrMovies(page: number, limit: number = 20, search?: string, filter?: MatchStatusFilter, status?: SuiviFilter, file?: FileFilter): Promise<PaginatedResponse<RadarrMovieListItem>> {
    let url = `/api/v1/radarr/movies?limit=${limit}&offset=${(page - 1) * limit}`;
    if (search) {
      url += `&search=${encodeURIComponent(search)}`;
    }
    if (filter) {
      url += `&filter=${filter}`;
    }
    if (status) {
      for (const value of status) {
        url += `&status=${value}`;
      }
    }
    if (file) {
      for (const value of file) {
        url += `&file=${value}`;
      }
    }
    const res = await apiFetch(url);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async listSonarrSeries(page: number, limit: number = 20, search?: string, filter?: MatchStatusFilter, refresh?: boolean, status?: SuiviFilter, file?: FileFilter): Promise<PaginatedResponse<SonarrSeriesListItem>> {
    let url = `/api/v1/sonarr/series?limit=${limit}&offset=${(page - 1) * limit}`;
    if (search) {
      url += `&search=${encodeURIComponent(search)}`;
    }
    if (filter) {
      url += `&filter=${filter}`;
    }
    if (refresh) {
      url += `&refresh=true`;
    }
    if (status) {
      for (const value of status) {
        url += `&status=${value}`;
      }
    }
    if (file) {
      for (const value of file) {
        url += `&file=${value}`;
      }
    }
    const res = await apiFetch(url);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getRadarrSonarrStats(): Promise<RadarrSonarrStats> {
    const res = await apiFetch('/api/v1/radarr-sonarr/stats');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getRadarrMovieMatches(radarrId: number): Promise<RadarrMovieMatchesResponse> {
    const res = await apiFetch(`/api/v1/radarr/movies/${radarrId}/matches`);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getSonarrSeriesEpisodes(sonarrId: number): Promise<SonarrSeriesEpisodesResponse> {
    const res = await apiFetch(`/api/v1/sonarr/series/${sonarrId}/episodes`);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getItem(id: number): Promise<PlaylistItem> {
    const res = await apiFetch(`/api/v1/items/${id}`);
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getItemRatings(id: number, signal?: AbortSignal): Promise<ItemRatings> {
    const res = await apiFetch(`/api/v1/items/${id}/ratings`, { signal });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  /** Ratings of a title the playlist holds no item of. */
  async getTitleRatings(mediaType: 'movie' | 'tv', tmdbId: number, signal?: AbortSignal): Promise<ItemRatings> {
    const res = await apiFetch(`/api/v1/ratings/${mediaType}/${tmdbId}`, { signal });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getSuggestions(
    options: {
      type?: SuggestionType;
      recent?: boolean;
      limit?: number;
      offset?: number;
      mode?: SuggestionMode;
      /** A title matches when it has at least one of these genres. */
      genres?: readonly string[];
      /** Years that are multiples of 10, such as 1980. A title matches any of them. */
      decades?: readonly number[];
    } = {},
    signal?: AbortSignal
  ): Promise<SuggestionsPage> {
    const { type = 'all', recent = false, limit = 20, offset = 0, mode, genres = [], decades = [] } = options;
    const params = new URLSearchParams({
      type,
      recent: String(recent),
      limit: String(limit),
      offset: String(offset),
    });
    // Only what is set is sent, so a request without them is the one the server always answered.
    if (mode) params.set('mode', mode);
    genres.forEach(genre => params.append('genre', genre));
    decades.forEach(decade => params.append('decade', String(decade)));
    const res = await apiFetch(`/api/v1/suggestions?${params.toString()}`, { signal });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  /** Marks a title "not interested": it is removed from every suggestions response until restored. */
  async dismissSuggestion(
    mediaType: 'movie' | 'tv',
    tmdbId: number,
    signal?: AbortSignal
  ): Promise<Pick<DismissedSuggestion, 'media_type' | 'tmdb_id' | 'dismissed_at'>> {
    const res = await apiFetch('/api/v1/suggestions/dismissals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ media_type: mediaType, tmdb_id: tmdbId }),
      signal,
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getDismissedSuggestions(
    options: { limit?: number; offset?: number } = {},
    signal?: AbortSignal
  ): Promise<DismissedSuggestionsPage> {
    const { limit = 20, offset = 0 } = options;
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    const res = await apiFetch(`/api/v1/suggestions/dismissals?${params.toString()}`, { signal });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  /** Removes a dismissal. Idempotent: restoring a title that is not dismissed succeeds too. */
  async restoreSuggestion(mediaType: 'movie' | 'tv', tmdbId: number, signal?: AbortSignal): Promise<void> {
    const res = await apiFetch(
      `/api/v1/suggestions/dismissals/${encodeURIComponent(mediaType)}/${encodeURIComponent(String(tmdbId))}`,
      { method: 'DELETE', signal }
    );
    if (!res.ok) return throwApiError(res);
  },

  async getSystemStatus(): Promise<SystemStatusResponse> {
    const res = await apiFetch('/api/v1/system/status');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async testIntegration(service: IntegrationTestService, url: string, apiKey: string): Promise<IntegrationTestResult> {
    const res = await apiFetch('/api/v1/settings/integrations/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service, url, api_key: apiKey }),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getSettings(): Promise<{ settings: SettingsField[] }> {
    const res = await apiFetch('/api/v1/settings');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async setSetting(key: string, value: unknown): Promise<SettingsField> {
    const res = await apiFetch(`/api/v1/settings/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async clearSetting(key: string): Promise<SettingsField> {
    const res = await apiFetch(`/api/v1/settings/${encodeURIComponent(key)}`, { method: 'DELETE' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getM3uSourcesOrigin(): Promise<{ sources: M3uSource[] }> {
    const res = await apiFetch('/api/v1/m3u/sources/origin');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getM3uSources(): Promise<{ sources: M3uSource[] }> {
    const res = await apiFetch('/api/v1/m3u/sources');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async createM3uSource(name: string, payload: M3uSourceInput): Promise<M3uSource> {
    const res = await apiFetch('/api/v1/m3u/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, ...payload }),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async updateM3uSource(name: string, payload: M3uSourceInput): Promise<M3uSource> {
    const res = await apiFetch(`/api/v1/m3u/sources/${encodeURIComponent(name)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async deleteM3uSource(name: string): Promise<unknown> {
    const res = await apiFetch(`/api/v1/m3u/sources/${encodeURIComponent(name)}`, { method: 'DELETE' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getScheduleWindows(): Promise<{ windows: ScheduleWindow[] }> {
    const res = await apiFetch('/api/v1/bandwidth-schedule/windows');
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async createScheduleWindow(payload: ScheduleWindowInput): Promise<ScheduleWindow> {
    const res = await apiFetch('/api/v1/bandwidth-schedule/windows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async updateScheduleWindow(id: number, payload: ScheduleWindowInput): Promise<ScheduleWindow> {
    const res = await apiFetch(`/api/v1/bandwidth-schedule/windows/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async deleteScheduleWindow(id: number): Promise<unknown> {
    const res = await apiFetch(`/api/v1/bandwidth-schedule/windows/${id}`, { method: 'DELETE' });
    if (!res.ok) return throwApiError(res);
    return res.json();
  },

  async getEffectivePolicy(): Promise<EffectivePolicy> {
    const res = await apiFetch('/api/v1/bandwidth-schedule/effective-policy');
    if (!res.ok) return throwApiError(res);
    return res.json();
  }
};
