import { SettingsGroupFieldSpec } from './components/SettingsGroupCard';

// Field-group definitions shared between the Intégrations/Notifications/
// Avancé tab sections (which render them) and ConfigurationPage (which
// needs their keys to compute per-tab override counts). Kept in their own
// module, rather than exported alongside a component, so those component
// files stay fast-refresh-friendly (react-refresh/only-export-components).

export const RADARR_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'radarr.enabled', label: 'radarr.enabled', type: 'boolean' },
  { key: 'radarr.url', label: 'radarr.url' },
  { key: 'radarr.api_key', label: 'radarr.apiKey' },
  { key: 'radarr.sync_interval', label: 'radarr.syncInterval', type: 'number' },
  { key: 'radarr.quality_profile_id', label: 'radarr.qualityProfileId', type: 'number' },
];

export const SONARR_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'sonarr.enabled', label: 'sonarr.enabled', type: 'boolean' },
  { key: 'sonarr.url', label: 'sonarr.url' },
  { key: 'sonarr.api_key', label: 'sonarr.apiKey' },
  { key: 'sonarr.sync_interval', label: 'sonarr.syncInterval', type: 'number' },
  { key: 'sonarr.quality_profile_id', label: 'sonarr.qualityProfileId', type: 'number' },
];

export const TMDB_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'tmdb.enabled', label: 'tmdb.enabled', type: 'boolean' },
  { key: 'tmdb.api_key', label: 'tmdb.apiKey' },
  { key: 'tmdb.language', label: 'tmdb.language' },
  { key: 'tmdb.requests_per_second', label: 'tmdb.requestsPerSecond', type: 'number' },
];

// Optional: enables the Rotten Tomatoes scores in the track details panel.
// Read per request by the backend, so it never requires a restart.
export const MDBLIST_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'mdblist.api_key', label: 'mdblist.apiKey' },
];

export const JELLYFIN_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'jellyfin.enabled', label: 'jellyfin.enabled', type: 'boolean' },
  { key: 'jellyfin.url', label: 'jellyfin.url' },
  { key: 'jellyfin.api_key', label: 'jellyfin.apiKey' },
];

// Optional: links a title to its page in Seerr. Read by the browser only.
export const SEERR_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'seerr.external_url', label: 'seerr.externalUrl' },
];

export const NOTIFICATIONS_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'notifications.enabled', label: 'enabled', type: 'boolean' },
  { key: 'notifications.ntfy.enabled', label: 'ntfyEnabled', type: 'boolean' },
  { key: 'notifications.ntfy.server_url', label: 'ntfyServerUrl' },
  { key: 'notifications.ntfy.topic', label: 'ntfyTopic' },
  { key: 'notifications.ntfy.auth_token', label: 'ntfyAuthToken' },
];

export const DOWNLOADS_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'downloads.movies_path', label: 'moviesPath' },
  { key: 'downloads.tvshows_path', label: 'tvshowsPath' },
  { key: 'downloads.temp_dir', label: 'tempDir' },
  { key: 'downloads.max_parallel', label: 'maxParallel', type: 'number' },
  { key: 'downloads.timeout', label: 'timeout', type: 'number' },
  { key: 'downloads.retry_attempts', label: 'retryAttempts', type: 'number' },
  { key: 'downloads.resume_enabled', label: 'resumeEnabled', type: 'boolean' },
  { key: 'downloads.progress_interval_mb', label: 'progressIntervalMb', type: 'number' },
  { key: 'downloads.progress_interval_seconds', label: 'progressIntervalSeconds', type: 'number' },
  { key: 'downloads.lock_timeout_minutes', label: 'lockTimeoutMinutes', type: 'number' },
  { key: 'downloads.max_retry_attempts', label: 'maxRetryAttempts', type: 'number' },
  { key: 'downloads.min_file_size_mb', label: 'minFileSizeMb', type: 'number' },
  { key: 'downloads.force_tier_probability', label: 'forceTierProbability', type: 'number' },
];

const LOG_LEVEL_OPTIONS: { value: string; labelKey: string }[] = [
  { value: 'debug', labelKey: 'logLevels.debug' },
  { value: 'info', labelKey: 'logLevels.info' },
  { value: 'warn', labelKey: 'logLevels.warn' },
  { value: 'error', labelKey: 'logLevels.error' },
];

export const LOGGING_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'logging.app.level', label: 'appLevel', type: 'select', options: LOG_LEVEL_OPTIONS },
  { key: 'logging.database.level', label: 'databaseLevel', type: 'select', options: LOG_LEVEL_OPTIONS },
  { key: 'logging.format', label: 'format' },
];

export const M3U_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'm3u.update_interval', label: 'updateInterval', type: 'number' },
];

// Size of the ranking of the Suggestions page. Read per request by the backend.
export const SUGGESTIONS_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'suggestions.max_results', label: 'maxResults', type: 'number' },
];

const PLAYBACK_ACTION_OPTIONS: { value: string; labelKey: string }[] = [
  { value: 'throttle', labelKey: 'bandwidthSchedule.actions.throttle' },
  { value: 'stop', labelKey: 'bandwidthSchedule.actions.stop' },
];

// Shared throttle rate and Jellyfin-based throttle settings, rendered
// together in the bandwidth-schedule section (see
// frontend-bandwidth-schedule-management). downloads.throttle_rate_kbps
// lives under the "Downloads" config section, but is grouped here rather
// than in DOWNLOADS_FIELDS since it is only meaningful alongside the
// schedule/Jellyfin signals that trigger it.
export const BANDWIDTH_THROTTLE_FIELDS: SettingsGroupFieldSpec[] = [
  { key: 'downloads.throttle_rate_kbps', label: 'throttleRateKbps', type: 'number' },
  { key: 'jellyfin.playback_check_enabled', label: 'playbackCheckEnabled', type: 'boolean' },
  { key: 'jellyfin.playback_action', label: 'playbackAction', type: 'select', options: PLAYBACK_ACTION_OPTIONS },
  { key: 'jellyfin.playback_poll_interval_seconds', label: 'playbackPollIntervalSeconds', type: 'number' },
];

export const INTEGRATIONS_SETTINGS_KEYS: string[] = [
  ...RADARR_FIELDS, ...SONARR_FIELDS, ...TMDB_FIELDS, ...MDBLIST_FIELDS, ...JELLYFIN_FIELDS, ...SEERR_FIELDS,
].map(f => f.key);

export const NOTIFICATIONS_SETTINGS_KEYS: string[] = NOTIFICATIONS_FIELDS.map(f => f.key);

export const ADVANCED_SETTINGS_KEYS: string[] = [
  ...DOWNLOADS_FIELDS, ...LOGGING_FIELDS, ...M3U_FIELDS, ...SUGGESTIONS_FIELDS, ...BANDWIDTH_THROTTLE_FIELDS,
].map(f => f.key);
