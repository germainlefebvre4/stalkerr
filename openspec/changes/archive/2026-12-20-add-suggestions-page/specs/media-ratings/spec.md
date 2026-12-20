# Spec Delta

## ADDED Requirements

### Requirement: TMDB-Only Batch Refresh
The ratings service SHALL provide a way to refresh only the TMDB score of a given movie or TV show, without querying MDBList and without reading its credential. It SHALL store its result in the same cache entry, with the same TMDB fetch time and the same conversion rules, as the per-item lookup, and SHALL leave the Rotten Tomatoes values and their fetch time untouched.

#### Scenario: Refresh leaves Rotten Tomatoes untouched
- **WHEN** a TMDB-only refresh runs for a title that has cached Rotten Tomatoes values
- **THEN** the TMDB score and its fetch time SHALL be updated and the Rotten Tomatoes values and their fetch time SHALL be unchanged

#### Scenario: Works without an MDBList key
- **WHEN** no MDBList API key is configured and a TMDB-only refresh runs
- **THEN** it SHALL succeed using only TMDB and no ratings status SHALL be recorded for Rotten Tomatoes

#### Scenario: Per-item lookup reuses the refreshed score
- **WHEN** a TMDB-only refresh stored a title's score less than 72 hours ago and a client requests the ratings of one of its items
- **THEN** the response SHALL carry the stored TMDB score with no TMDB request

### Requirement: Bulk TMDB Scoring Is Not an MDBList Call
Pre-fetching TMDB scores for many titles during `stalkeer process` SHALL NOT be considered enrichment of Rotten Tomatoes data: the MDBList bounds of this capability (lazy, per-item, never during processing) SHALL remain in force unchanged.

#### Scenario: Process run with a key configured
- **WHEN** `stalkeer process` pre-fetches TMDB scores while an MDBList key is configured
- **THEN** no request SHALL be sent to MDBList during the run
