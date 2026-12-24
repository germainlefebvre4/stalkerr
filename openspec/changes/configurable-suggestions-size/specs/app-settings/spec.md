# Spec Delta

## ADDED Requirements

### Requirement: Suggestions Ranking Size Setting
`suggestions.max_results` SHALL be an overridable applicative field. It SHALL NOT be sensitive and SHALL NOT require a restart. `suggestions.discovery_window` SHALL remain outside the overridable fields.

#### Scenario: Reading the field
- **WHEN** a client requests the settings and no override is stored
- **THEN** `suggestions.max_results` SHALL be listed with its file/env/default value (default 100), origin "config" and no restart required

#### Scenario: Resetting the field
- **WHEN** a stored override of 50 is removed while the file value is 200
- **THEN** the effective value SHALL be 200 and its origin SHALL report as "config"

#### Scenario: Discovery window stays file-only
- **WHEN** a client tries to store an override for `suggestions.discovery_window`
- **THEN** the system SHALL reject the request as an unknown settings field

### Requirement: Suggestions Ranking Size Bounds
An override of `suggestions.max_results` SHALL be a whole number of at least 1. Any other value SHALL be rejected with a `400` response, without storing anything or replacing a previous override.

#### Scenario: Zero or negative value
- **WHEN** a client stores 0 or -5 for `suggestions.max_results`
- **THEN** the response SHALL be `400` and the effective value SHALL be unchanged

#### Scenario: Value that is not a whole number
- **WHEN** a client stores 1.5 or a text value for `suggestions.max_results`
- **THEN** the response SHALL be `400` and the effective value SHALL be unchanged
