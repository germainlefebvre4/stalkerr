# app-settings Specification

## Purpose

Defines the generic backend mechanism that lets any applicative configuration field (Radarr, Sonarr, TMDB, Jellyfin, Notifications, Downloads, logging, and the M3U refresh interval) be overridden at runtime from the application itself, with each field's effective value and origin resolved independently, and read-only exposure of the bootstrap configuration this mechanism does not cover.

## Requirements

### Requirement: Overridable Applicative Settings Fields
The system SHALL allow each applicative configuration field (Radarr, Sonarr, TMDB, Jellyfin, Seerr, Notifications, Downloads, logging level/format fields, and `m3u.update_interval`) to be overridden independently via a settings-override API, without requiring any other field of the same section to also be overridden. `m3u.update_interval` is covered here because it is a scalar field; the `m3u.sources` list itself is covered separately by `m3u-source-overrides`.

#### Scenario: Overriding one field leaves siblings untouched
- **WHEN** an override is set for `radarr.api_key` only
- **THEN** `radarr.url`, `radarr.enabled`, `radarr.sync_interval`, and `radarr.quality_profile_id` SHALL continue to resolve from their file/env/default values, unaffected by the `radarr.api_key` override

### Requirement: Effective Field Resolution
For each overridable field, the system SHALL resolve its effective value as the stored override if one exists, or the field's file/env/default-resolved value otherwise, and SHALL apply the effective value wherever that configuration field is used.

#### Scenario: No override stored
- **WHEN** a field has no stored override
- **THEN** the system SHALL use its existing file/env/default-resolved value

#### Scenario: Override stored
- **WHEN** a field has a stored override
- **THEN** the system SHALL use the stored override's value in place of the file/env/default-resolved value

#### Scenario: Override stored and used by a command-line command
- **WHEN** `radarr.api_key` has a stored override and a command-line command (for example `download`) builds its Radarr client
- **THEN** the command SHALL authenticate with the stored override's value, not with the file/env-provided value

### Requirement: Field Origin Exposure
The system SHALL expose, for each overridable field, its effective value together with a two-state origin: "interface" when a stored override is applied, or "config" when the file/env/default-resolved value is applied. The system SHALL NOT distinguish a file-provided value from an environment-provided value in this origin.

#### Scenario: Fetching an unoverridden field's origin
- **WHEN** a client requests an overridable field that has no stored override
- **THEN** the system SHALL report its origin as "config"

#### Scenario: Fetching an overridden field's origin
- **WHEN** a client requests an overridable field that has a stored override
- **THEN** the system SHALL report its origin as "interface"

### Requirement: Clearing a Field Override
The system SHALL allow removing a stored override for a field, after which the field's effective value SHALL revert to its file/env/default-resolved value.

#### Scenario: Clearing a stored override
- **WHEN** a stored override for `tmdb.api_key` is removed
- **THEN** the effective value of `tmdb.api_key` SHALL revert to its file/env/default-resolved value, and its origin SHALL report as "config"

### Requirement: Re-Overriding a Field Replaces Its Previous Value
Storing a new override for a field that already has a stored override SHALL replace the previous override's value. The system SHALL NOT create an additional override for the same field or leave the previous value in effect alongside the new one.

#### Scenario: Overriding an already-overridden field
- **WHEN** a stored override already exists for `radarr.url`, and a new override is stored for `radarr.url` with a different value
- **THEN** the field's effective value SHALL reflect only the new override, replacing the previous one, and its origin SHALL still report as "interface"

### Requirement: Restart-Required Field Exposure
The system SHALL expose, for each overridable field, whether a change to its stored override takes effect immediately or requires an application restart. Only `tmdb.api_key`, `tmdb.language`, `tmdb.requests_per_second`, `downloads.timeout`, `downloads.retry_attempts`, and `downloads.min_file_size_mb` SHALL be reported as requiring a restart; every other overridable field SHALL be reported as taking effect immediately.

#### Scenario: Reading a field that applies immediately
- **WHEN** a client requests `radarr.api_key`
- **THEN** the system SHALL report that no restart is required for a change to that field to take effect

#### Scenario: Reading a field that requires a restart
- **WHEN** a client requests `tmdb.api_key`
- **THEN** the system SHALL report that an application restart is required for a change to that field to take effect

### Requirement: Bootstrap Configuration Remains Read-Only
The system SHALL expose `database.host`, `database.port`, `database.user`, `database.password`, `database.dbname`, `database.sslmode`, `api.port`, `metrics.port`, `metrics.enabled`, and `metrics.path` for display with their origin, but SHALL NOT accept a stored override for any of these fields, since the system needs their file/env-resolved values before it can reach its database or bind its ports (`metrics.path` is bound together with `metrics.port`/`metrics.enabled` when the metrics listener starts, so it shares their lifecycle). `database.password` SHALL be masked the same way a sensitive field is (see Sensitive Field Masking), since it is a credential like any overridable API key or token.

#### Scenario: Reading bootstrap configuration
- **WHEN** a client requests the bootstrap configuration
- **THEN** the system SHALL return each bootstrap field's file/env/default-resolved value with its origin reported as "config", except that `database.password`'s value SHALL be masked per Sensitive Field Masking rather than returned raw — its origin SHALL still be reported as "config"

#### Scenario: Attempting to override a bootstrap field
- **WHEN** a client attempts to store an override for `database.host`, `database.port`, `database.user`, `database.password`, `database.dbname`, `database.sslmode`, `api.port`, `metrics.port`, `metrics.enabled`, or `metrics.path`
- **THEN** the system SHALL reject the request without storing any override

### Requirement: Boot Without Applicative Configuration
The system SHALL start successfully when none of the overridable applicative fields are set in `config.yml`, environment variables, or as stored overrides, provided the bootstrap configuration is valid.

#### Scenario: Starting with no applicative configuration
- **WHEN** `config.yml` and environment variables define only valid bootstrap configuration and no Radarr, Sonarr, TMDB, Jellyfin, Notifications, Downloads, logging, or `m3u.update_interval` configuration exists anywhere
- **THEN** the system SHALL start successfully, with every overridable applicative field resolving to its built-in default (or empty/disabled where no default exists) until a value is set via `config.yml`, an environment variable, or a stored override

### Requirement: Sensitive Field Masking
The system SHALL mask the value of sensitive fields (any API key, auth token, or password field, including the non-overridable `database.password`) wherever they are returned via the settings API — as a stored override, a file/env/default-resolved value, or a read-only bootstrap value — returning only whether a value is set rather than the value itself.

#### Scenario: Reading a sensitive field with a value set
- **WHEN** a client requests the effective value of `radarr.api_key` and a non-empty value is resolved (from override or config)
- **THEN** the system SHALL indicate that a value is set without returning the raw value

#### Scenario: Reading a sensitive field with no value set
- **WHEN** a client requests the effective value of `notifications.ntfy.auth_token` and no value is resolved from any source
- **THEN** the system SHALL indicate that no value is set

#### Scenario: Reading the bootstrap database password
- **WHEN** a client requests the bootstrap configuration and `database.password` resolves to a non-empty value
- **THEN** the system SHALL indicate that a value is set without returning the raw password

### Requirement: Command-Line Commands Apply Stored Overrides
Every command-line command that reads an overridable applicative field SHALL resolve that field's effective value from stored overrides as well as file/env/default values, exactly as the API server does.

#### Scenario: Scheduled job uses a key corrected from the interface
- **WHEN** the Radarr API key in the Secret is outdated, a valid key was stored as an override from the interface, and the `download` command runs
- **THEN** the command SHALL call Radarr with the stored key and SHALL NOT fail with an authentication error caused by the outdated Secret value

#### Scenario: Overridden log level applies to a command
- **WHEN** `logging.app.level` has a stored override and a command-line command starts
- **THEN** the command SHALL log at the overridden level once the database is connected

#### Scenario: Overridden M3U sources apply to a command
- **WHEN** the M3U source list has a stored override and a command-line command iterates M3U sources
- **THEN** the command SHALL use the effective source list, not only the file-configured one

### Requirement: Unreadable Overrides Are Reported
The system SHALL report, with a warning that names the cause, any resolution of the effective configuration that could not read stored overrides because the database was unavailable, and SHALL then fall back to file/env/default values. It SHALL NOT silently ignore stored overrides.

#### Scenario: Effective configuration resolved without a database connection
- **WHEN** the effective configuration is resolved while no database connection exists
- **THEN** the system SHALL log a warning stating that stored overrides were not applied

#### Scenario: Command that does not require the database cannot reach it
- **WHEN** a command that works without the database (for example `cleanup`) runs and the database is unreachable
- **THEN** the command SHALL log a warning that overrides were not applied and SHALL continue with file/env/default values

#### Scenario: Command that requires the database cannot reach it
- **WHEN** a command that requires the database (for example `download`) runs and the database is unreachable
- **THEN** the command SHALL exit with an error and SHALL NOT proceed using file/env values alone

### Requirement: MDBList API Key Setting
The system SHALL provide `mdblist.api_key` as an overridable applicative settings field, resolved with the same file/env/default and stored-override rules and the same origin reporting as other fields. It SHALL default to empty, which means Rotten Tomatoes data is not configured. It SHALL be treated as a sensitive field and SHALL take effect immediately, without a restart.

#### Scenario: Default is empty
- **WHEN** no file, environment or stored value defines `mdblist.api_key`
- **THEN** its effective value SHALL be empty and its origin SHALL report as "config"

#### Scenario: Provided through the environment
- **WHEN** the `MDBLIST_API_KEY` environment variable is set and no override is stored
- **THEN** the effective value SHALL be the environment value and its origin SHALL report as "config"

#### Scenario: Overridden at runtime
- **WHEN** a client stores an override for `mdblist.api_key`
- **THEN** the next feature that uses the key SHALL use the stored value without a restart, and the field SHALL be reported as not requiring a restart

#### Scenario: Masked in settings responses
- **WHEN** a client reads `mdblist.api_key` through the settings API and a value is set
- **THEN** the system SHALL indicate that a value is set without returning the raw key

### Requirement: Seerr External URL Setting
The system SHALL provide `seerr.external_url` as an overridable applicative settings field, resolved with the same file/env/default and stored-override rules and origin reporting as other fields. It SHALL default to empty, SHALL NOT be treated as sensitive, and SHALL take effect without a restart.

#### Scenario: Default is empty
- **WHEN** no file, environment or stored value defines `seerr.external_url`
- **THEN** its effective value SHALL be empty and its origin SHALL report as "config"

#### Scenario: Provided through the environment
- **WHEN** `STALKEER_SEERR_EXTERNAL_URL` or `SEERR_EXTERNAL_URL` is set and no override is stored
- **THEN** the effective value SHALL be the environment value and its origin SHALL report as "config"

#### Scenario: Overridden at runtime
- **WHEN** a client stores an override for `seerr.external_url`
- **THEN** the settings API SHALL return that value in clear, with origin "interface" and no restart required
