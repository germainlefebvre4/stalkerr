# Spec Delta

## MODIFIED Requirements

### Requirement: Overridable Applicative Settings Fields
The system SHALL allow each applicative configuration field (Radarr, Sonarr, TMDB, Jellyfin, Seerr, Notifications, Downloads, logging level/format fields, and `m3u.update_interval`) to be overridden independently via a settings-override API, without requiring any other field of the same section to also be overridden. `m3u.update_interval` is covered here because it is a scalar field; the `m3u.sources` list itself is covered separately by `m3u-source-overrides`.

#### Scenario: Overriding one field leaves siblings untouched
- **WHEN** an override is set for `radarr.api_key` only
- **THEN** `radarr.url`, `radarr.enabled`, `radarr.sync_interval`, and `radarr.quality_profile_id` SHALL continue to resolve from their file/env/default values, unaffected by the `radarr.api_key` override

## ADDED Requirements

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
