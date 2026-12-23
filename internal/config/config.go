package config

import (
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/spf13/viper"
)

// Config holds the application configuration
type Config struct {
	Database      DatabaseConfig      `mapstructure:"database"`
	M3U           M3UConfig           `mapstructure:"m3u"`
	Filter        FilterConfig        `mapstructure:"filter"`
	Logging       LoggingConfig       `mapstructure:"logging"`
	API           APIConfig           `mapstructure:"api"`
	TMDB          TMDBConfig          `mapstructure:"tmdb"`
	Suggestions   SuggestionsConfig   `mapstructure:"suggestions"`
	MDBList       MDBListConfig       `mapstructure:"mdblist"`
	Radarr        RadarrConfig        `mapstructure:"radarr"`
	Sonarr        SonarrConfig        `mapstructure:"sonarr"`
	Jellyfin      JellyfinConfig      `mapstructure:"jellyfin"`
	Seerr         SeerrConfig         `mapstructure:"seerr"`
	Downloads     DownloadsConfig     `mapstructure:"downloads"`
	Metrics       MetricsConfig       `mapstructure:"metrics"`
	Notifications NotificationsConfig `mapstructure:"notifications"`
}

// DatabaseConfig holds database connection settings
type DatabaseConfig struct {
	Host     string `mapstructure:"host"`
	Port     int    `mapstructure:"port"`
	User     string `mapstructure:"user"`
	Password string `mapstructure:"password"`
	DBName   string `mapstructure:"dbname"`
	SSLMode  string `mapstructure:"sslmode"`
}

// M3UConfig holds M3U playlist settings
type M3UConfig struct {
	UpdateInterval int `mapstructure:"update_interval"`
	// Sources lists every M3U source to download/process in a single run.
	// It is required and must be non-empty (enforced in validate()).
	Sources []M3USourceConfig `mapstructure:"sources"`
}

// M3USourceConfig holds settings for a single M3U playlist source, used when
// more than one source is configured via m3u.sources.
type M3USourceConfig struct {
	Name     string            `mapstructure:"name"`
	FilePath string            `mapstructure:"file_path"`
	Download M3UDownloadConfig `mapstructure:"download"`
}

// M3UDownloadConfig holds M3U download settings
type M3UDownloadConfig struct {
	Enabled        bool   `mapstructure:"enabled"`
	URL            string `mapstructure:"url"`
	ArchiveDir     string `mapstructure:"archive_dir"`
	RetentionCount int    `mapstructure:"retention_count"`
	MaxFileSizeMB  int64  `mapstructure:"max_file_size_mb"`
	TimeoutSeconds int    `mapstructure:"timeout_seconds"`
	RetryAttempts  int    `mapstructure:"retry_attempts"`
	AuthUsername   string `mapstructure:"auth_username"`
	AuthPassword   string `mapstructure:"auth_password"`
}

// FilterConfig holds filter settings
type FilterConfig struct {
	GroupTitle FilterDef `mapstructure:"group_title"`
	TvgName    FilterDef `mapstructure:"tvg_name"`
}

// FilterDef represents a filter definition
type FilterDef struct {
	IncludePatterns []string `mapstructure:"include_patterns"`
	ExcludePatterns []string `mapstructure:"exclude_patterns"`
}

// LoggingConfig holds logging settings
type LoggingConfig struct {
	// Legacy field (deprecated but supported)
	Level  string `mapstructure:"level"`
	Format string `mapstructure:"format"`

	// New modular configuration
	App      LogLevelConfig `mapstructure:"app"`
	Database LogLevelConfig `mapstructure:"database"`
}

// LogLevelConfig represents log level configuration for a specific component
type LogLevelConfig struct {
	Level string `mapstructure:"level"` // debug, info, warn, error
}

// APIConfig holds API server settings
type APIConfig struct {
	Port int `mapstructure:"port"`
}

// TMDBConfig holds TMDB API settings
type TMDBConfig struct {
	APIKey            string  `mapstructure:"api_key"`
	Language          string  `mapstructure:"language"`
	Enabled           bool    `mapstructure:"enabled"`
	RequestsPerSecond float64 `mapstructure:"requests_per_second"`
	// RatingsBackfillMaxTitles caps how many titles the TMDB ratings backfill
	// of `stalkeer process` looks up per run.
	RatingsBackfillMaxTitles int `mapstructure:"ratings_backfill_max_titles"`
	// RatingsBackfillBudget caps how long that step may run.
	RatingsBackfillBudget time.Duration `mapstructure:"ratings_backfill_budget"`
}

// SuggestionsConfig holds the settings of the Suggestions page.
type SuggestionsConfig struct {
	// MaxResults is the number of best-ranked titles the suggestions API
	// exposes, after ranking and the Radarr/Sonarr library exclusion.
	MaxResults int `mapstructure:"max_results"`
	// DiscoveryWindow is the number of best-ranked titles the "discoveries"
	// mode draws its weekly selection from. A value below MaxResults is raised
	// to it and an invalid value falls back to the default (see the api
	// package), so it is stored as read.
	DiscoveryWindow int `mapstructure:"discovery_window"`
}

// MDBListConfig holds MDBList API settings (optional, enables Rotten Tomatoes scores)
type MDBListConfig struct {
	APIKey string `mapstructure:"api_key"`
}

// RadarrConfig holds Radarr integration settings
type RadarrConfig struct {
	URL              string `mapstructure:"url"`
	APIKey           string `mapstructure:"api_key"`
	Enabled          bool   `mapstructure:"enabled"`
	SyncInterval     int    `mapstructure:"sync_interval"`
	QualityProfileID int    `mapstructure:"quality_profile_id"`
}

// SonarrConfig holds Sonarr integration settings
type SonarrConfig struct {
	URL              string `mapstructure:"url"`
	APIKey           string `mapstructure:"api_key"`
	Enabled          bool   `mapstructure:"enabled"`
	SyncInterval     int    `mapstructure:"sync_interval"`
	QualityProfileID int    `mapstructure:"quality_profile_id"`
}

// JellyfinConfig holds Jellyfin integration settings
type JellyfinConfig struct {
	URL     string `mapstructure:"url"`
	APIKey  string `mapstructure:"api_key"`
	Enabled bool   `mapstructure:"enabled"`
	// PlaybackCheckEnabled enables polling Jellyfin's active-playback state
	// as a second, independent signal for the adaptive-download-throttling
	// effective policy.
	PlaybackCheckEnabled bool `mapstructure:"playback_check_enabled"`
	// PlaybackAction is the effective-policy action ("throttle" or "stop")
	// contributed while Jellyfin active playback is detected.
	PlaybackAction string `mapstructure:"playback_action"`
	// PlaybackPollIntervalSeconds is how often Jellyfin's active-playback
	// state is re-checked.
	PlaybackPollIntervalSeconds int `mapstructure:"playback_poll_interval_seconds"`
}

// SeerrConfig holds the settings of the Seerr integration.
type SeerrConfig struct {
	// ExternalURL is the address of Seerr as the user's browser reaches it,
	// used by the dashboard to link a title to its Seerr page. It is not
	// called by the server.
	ExternalURL string `mapstructure:"external_url"`
}

// NotificationsConfig holds push notification settings for alerting
// operators of failed or broken scheduled runs.
type NotificationsConfig struct {
	Enabled bool       `mapstructure:"enabled"`
	Ntfy    NtfyConfig `mapstructure:"ntfy"`
}

// NtfyConfig holds ntfy (https://ntfy.sh) channel settings.
type NtfyConfig struct {
	Enabled   bool   `mapstructure:"enabled"`
	ServerURL string `mapstructure:"server_url"`
	Topic     string `mapstructure:"topic"`
	AuthToken string `mapstructure:"auth_token"`
}

// MetricsConfig holds Prometheus metrics exposition settings
type MetricsConfig struct {
	Enabled bool   `mapstructure:"enabled"`
	Port    int    `mapstructure:"port"`
	Path    string `mapstructure:"path"`
}

// DownloadsConfig holds download settings
type DownloadsConfig struct {
	MoviesPath              string `mapstructure:"movies_path"`
	TVShowsPath             string `mapstructure:"tvshows_path"`
	TempDir                 string `mapstructure:"temp_dir"`
	MaxParallel             int    `mapstructure:"max_parallel"`
	Timeout                 int    `mapstructure:"timeout"`
	RetryAttempts           int    `mapstructure:"retry_attempts"`
	ResumeEnabled           bool   `mapstructure:"resume_enabled"`
	ProgressIntervalMB      int64  `mapstructure:"progress_interval_mb"`
	ProgressIntervalSeconds int    `mapstructure:"progress_interval_seconds"`
	LockTimeoutMinutes      int    `mapstructure:"lock_timeout_minutes"`
	MaxRetryAttempts        int    `mapstructure:"max_retry_attempts"`
	// MinFileSizeMB is the minimum size (in MB) a downloaded file must reach to
	// be considered a successful transfer; smaller transfers are treated as a
	// retryable failure (e.g. a dead source link returning an empty body).
	MinFileSizeMB int64 `mapstructure:"min_file_size_mb"`
	// ForceTierProbability is the probability (0-1) that the unified `download`
	// command's scheduler draws from tier 2 (already-downloaded content eligible
	// for re-download/upgrade) instead of tier 1 (missing content) on a given draw.
	ForceTierProbability float64 `mapstructure:"force_tier_probability"`
	// ThrottleRateKbps is the single shared aggregate rate cap (in kilobits
	// per second) applied across all concurrent transfers whenever the
	// adaptive-download-throttling effective policy is "throttle".
	ThrottleRateKbps int `mapstructure:"throttle_rate_kbps"`
}

var cfg *Config

// bindEnvWithAlternatives binds a viper key to environment variables with alternative names
// This allows supporting both STALKEER_DATABASE_HOST and DB_HOST for the same config key
func bindEnvWithAlternatives(key string, alternatives ...string) {
	viper.BindEnv(key)
	for _, alt := range alternatives {
		if value := os.Getenv(alt); value != "" {
			viper.Set(key, value)
			break
		}
	}
}

// Load reads configuration from file and environment variables
func Load() error {
	viper.SetConfigName("config")
	viper.SetConfigType("yaml")
	viper.AddConfigPath(".")
	viper.AddConfigPath("./config")
	viper.AddConfigPath("/etc/stalkeer")

	// Set defaults
	setDefaults()

	// Enable environment variable overrides
	viper.SetEnvPrefix("STALKEER")
	viper.SetEnvKeyReplacer(strings.NewReplacer(".", "_"))
	viper.AutomaticEnv()

	// Bind environment variables explicitly for nested config
	// Support both STALKEER_ prefix and Docker-style env vars (DB_HOST, DB_PORT, etc.)
	bindEnvWithAlternatives("database.host", "DB_HOST")
	bindEnvWithAlternatives("database.port", "DB_PORT")
	bindEnvWithAlternatives("database.user", "DB_USER")
	bindEnvWithAlternatives("database.password", "DB_PASSWORD")
	bindEnvWithAlternatives("database.dbname", "DB_NAME")
	bindEnvWithAlternatives("database.sslmode", "DB_SSLMODE")

	viper.BindEnv("m3u.update_interval")
	// m3u.sources is a list of structured entries and is config-file-only;
	// there is no equivalent flat env var binding for it.

	bindEnvWithAlternatives("logging.level", "LOG_LEVEL")
	viper.BindEnv("logging.format")
	viper.BindEnv("logging.app.level")
	viper.BindEnv("logging.database.level")

	bindEnvWithAlternatives("api.port", "API_PORT")

	bindEnvWithAlternatives("tmdb.api_key", "TMDB_API_KEY")
	viper.BindEnv("tmdb.language")
	viper.BindEnv("tmdb.enabled")
	viper.BindEnv("tmdb.requests_per_second")
	bindEnvWithAlternatives("tmdb.ratings_backfill_max_titles")
	bindEnvWithAlternatives("tmdb.ratings_backfill_budget")
	bindEnvWithAlternatives("suggestions.max_results")
	bindEnvWithAlternatives("suggestions.discovery_window")

	bindEnvWithAlternatives("mdblist.api_key", "MDBLIST_API_KEY")

	bindEnvWithAlternatives("radarr.url", "RADARR_URL")
	bindEnvWithAlternatives("radarr.api_key", "RADARR_API_KEY")
	viper.BindEnv("radarr.enabled")
	viper.BindEnv("radarr.sync_interval")
	viper.BindEnv("radarr.quality_profile_id")

	bindEnvWithAlternatives("sonarr.url", "SONARR_URL")
	bindEnvWithAlternatives("sonarr.api_key", "SONARR_API_KEY")
	viper.BindEnv("sonarr.enabled")
	viper.BindEnv("sonarr.sync_interval")
	viper.BindEnv("sonarr.quality_profile_id")

	bindEnvWithAlternatives("jellyfin.url", "JELLYFIN_URL")
	bindEnvWithAlternatives("jellyfin.api_key", "JELLYFIN_API_KEY")
	viper.BindEnv("jellyfin.enabled")

	bindEnvWithAlternatives("seerr.external_url", "SEERR_EXTERNAL_URL")

	viper.BindEnv("metrics.enabled")
	viper.BindEnv("metrics.port")
	viper.BindEnv("metrics.path")

	viper.BindEnv("notifications.enabled")
	viper.BindEnv("notifications.ntfy.enabled")
	viper.BindEnv("notifications.ntfy.server_url")
	viper.BindEnv("notifications.ntfy.topic")
	viper.BindEnv("notifications.ntfy.auth_token")

	bindEnvWithAlternatives("downloads.movies_path", "MOVIES_PATH")
	bindEnvWithAlternatives("downloads.tvshows_path", "TVSHOWS_PATH")
	bindEnvWithAlternatives("downloads.temp_dir", "TEMP_DIR")
	bindEnvWithAlternatives("downloads.max_parallel", "MAX_PARALLEL")
	bindEnvWithAlternatives("downloads.timeout", "DOWNLOAD_TIMEOUT")
	bindEnvWithAlternatives("downloads.retry_attempts", "RETRY_ATTEMPTS")

	// Special handling for DATABASE_URL
	if dbURL := os.Getenv("DATABASE_URL"); dbURL != "" {
		parseDatabaseURL(dbURL)
	}

	// Read config file if it exists
	if err := viper.ReadInConfig(); err != nil {
		if _, ok := err.(viper.ConfigFileNotFoundError); !ok {
			return fmt.Errorf("failed to read config file: %w", err)
		}
	}

	// Unmarshal into Config struct
	cfg = &Config{}
	if err := viper.Unmarshal(cfg); err != nil {
		return fmt.Errorf("failed to unmarshal config: %w", err)
	}

	// Validate required fields
	if err := validate(); err != nil {
		return fmt.Errorf("configuration validation failed: %w", err)
	}

	return nil
}

// Get returns the current configuration
func Get() *Config {
	if cfg == nil {
		return &Config{}
	}
	return cfg
}

// SetConfig sets the configuration instance directly (primarily for testing purposes)
func SetConfig(c *Config) {
	cfg = c
}

// Reload reloads the configuration from file
func Reload() error {
	return Load()
}

func setDefaults() {
	// Database defaults
	viper.SetDefault("database.host", "localhost")
	viper.SetDefault("database.port", 5432)
	viper.SetDefault("database.sslmode", "disable")

	// M3U defaults
	viper.SetDefault("m3u.update_interval", 3600)
	viper.SetDefault("m3u.download.enabled", false)
	viper.SetDefault("m3u.download.archive_dir", "./m3u_playlist")
	viper.SetDefault("m3u.download.retention_count", 5)
	viper.SetDefault("m3u.download.max_file_size_mb", 500)
	viper.SetDefault("m3u.download.timeout_seconds", 300)
	viper.SetDefault("m3u.download.retry_attempts", 3)
	viper.SetDefault("m3u.sources", []M3USourceConfig{})

	// Radarr defaults
	viper.SetDefault("radarr.enabled", false)
	viper.SetDefault("radarr.sync_interval", 3600)
	viper.SetDefault("radarr.quality_profile_id", 1)

	// Sonarr defaults
	viper.SetDefault("sonarr.enabled", false)
	viper.SetDefault("sonarr.sync_interval", 3600)
	viper.SetDefault("sonarr.quality_profile_id", 1)

	// Jellyfin defaults
	viper.SetDefault("jellyfin.enabled", false)
	viper.SetDefault("jellyfin.playback_check_enabled", false)
	viper.SetDefault("jellyfin.playback_action", "throttle")
	viper.SetDefault("jellyfin.playback_poll_interval_seconds", 20)

	// Seerr defaults (empty address = no "Open in Seerr" action)
	viper.SetDefault("seerr.external_url", "")

	// Downloads defaults
	viper.SetDefault("downloads.movies_path", "./data/downloads/movies")
	viper.SetDefault("downloads.tvshows_path", "./data/downloads/tvshows")
	viper.SetDefault("downloads.max_parallel", 0)
	viper.SetDefault("downloads.timeout", 300)
	viper.SetDefault("downloads.retry_attempts", 3)
	viper.SetDefault("downloads.resume_enabled", true)
	viper.SetDefault("downloads.progress_interval_mb", 10)
	viper.SetDefault("downloads.progress_interval_seconds", 30)
	viper.SetDefault("downloads.lock_timeout_minutes", 5)
	viper.SetDefault("downloads.max_retry_attempts", 5)
	viper.SetDefault("downloads.force_tier_probability", 0.1)
	viper.SetDefault("downloads.min_file_size_mb", 1)
	viper.SetDefault("downloads.throttle_rate_kbps", 0)

	// Logging defaults
	viper.SetDefault("logging.level", "info")
	viper.SetDefault("logging.format", "json")

	// TMDB defaults
	viper.SetDefault("tmdb.enabled", true)
	viper.SetDefault("tmdb.language", "en-US")
	viper.SetDefault("tmdb.requests_per_second", 4.0)
	viper.SetDefault("tmdb.ratings_backfill_max_titles", 2000)
	viper.SetDefault("tmdb.ratings_backfill_budget", 10*time.Minute)
	viper.SetDefault("suggestions.max_results", 100)
	viper.SetDefault("suggestions.discovery_window", 300)

	// MDBList defaults (empty key = Rotten Tomatoes data not configured)
	viper.SetDefault("mdblist.api_key", "")

	// API defaults
	viper.SetDefault("api.port", 8080)

	// Metrics defaults
	viper.SetDefault("metrics.enabled", false)
	viper.SetDefault("metrics.port", 8081)
	viper.SetDefault("metrics.path", "/metrics")

	// Notifications defaults
	viper.SetDefault("notifications.enabled", false)
	viper.SetDefault("notifications.ntfy.enabled", false)
}

func validate() error {
	if cfg.Database.User == "" {
		return fmt.Errorf("database.user is required")
	}
	if cfg.Database.DBName == "" {
		return fmt.Errorf("database.dbname is required")
	}
	// m3u.sources may be empty or absent: it is applicative configuration,
	// settable at runtime via the app-settings/m3u-source-overrides
	// mechanism, and the app must boot successfully with none configured
	// anywhere (see the app-settings and m3u-multi-source specs).

	validLevels := map[string]bool{"debug": true, "info": true, "warn": true, "error": true}
	validFormats := map[string]bool{"json": true, "text": true}

	// Validate logging format if set
	if cfg.Logging.Format != "" && !validFormats[cfg.Logging.Format] {
		return fmt.Errorf("logging.format must be one of: json, text")
	}

	// Validate legacy log level if set
	if cfg.Logging.Level != "" && !validLevels[cfg.Logging.Level] {
		return fmt.Errorf("logging.level must be one of: debug, info, warn, error")
	}

	// Validate app log level if set
	if cfg.Logging.App.Level != "" && !validLevels[cfg.Logging.App.Level] {
		return fmt.Errorf("logging.app.level must be one of: debug, info, warn, error")
	}

	// Validate database log level if set
	if cfg.Logging.Database.Level != "" && !validLevels[cfg.Logging.Database.Level] {
		return fmt.Errorf("logging.database.level must be one of: debug, info, warn, error")
	}

	return nil
}

// GetAppLogLevel returns the log level for application logging
// Priority: logging.app.level → logging.level → "info"
func (c *Config) GetAppLogLevel() string {
	if c.Logging.App.Level != "" {
		return c.Logging.App.Level
	}
	if c.Logging.Level != "" {
		return c.Logging.Level
	}
	return "info"
}

// GetDatabaseLogLevel returns the log level for database logging
// Priority: logging.database.level → logging.level → "info"
func (c *Config) GetDatabaseLogLevel() string {
	if c.Logging.Database.Level != "" {
		return c.Logging.Database.Level
	}
	if c.Logging.Level != "" {
		return c.Logging.Level
	}
	return "info"
}

// IsUsingLegacyLogging returns true if using deprecated logging.level
func (c *Config) IsUsingLegacyLogging() bool {
	return c.Logging.Level != "" && c.Logging.App.Level == "" && c.Logging.Database.Level == ""
}

func parseDatabaseURL(url string) {
	// Simple DATABASE_URL parser for postgres://user:password@host:port/dbname
	// This is a basic implementation; consider using a URL parsing library for production
	if strings.HasPrefix(url, "postgres://") || strings.HasPrefix(url, "postgresql://") {
		// Remove scheme
		url = strings.TrimPrefix(url, "postgres://")
		url = strings.TrimPrefix(url, "postgresql://")

		// Split credentials and host
		parts := strings.Split(url, "@")
		if len(parts) == 2 {
			// Parse credentials
			creds := strings.Split(parts[0], ":")
			if len(creds) == 2 {
				viper.Set("database.user", creds[0])
				viper.Set("database.password", creds[1])
			}

			// Parse host, port, and database
			hostParts := strings.Split(parts[1], "/")
			if len(hostParts) == 2 {
				hostPort := strings.Split(hostParts[0], ":")
				viper.Set("database.host", hostPort[0])
				if len(hostPort) == 2 {
					viper.Set("database.port", hostPort[1])
				}
				viper.Set("database.dbname", hostParts[1])
			}
		}
	}
}
