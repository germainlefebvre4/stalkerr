## ADDED Requirements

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
