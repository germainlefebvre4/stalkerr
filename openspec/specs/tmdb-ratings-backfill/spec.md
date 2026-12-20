# tmdb-ratings-backfill Specification

## Purpose

Pre-fetches the TMDB user score of candidate titles during `stalkeer process`, in bounded and prioritized batches, so the suggestions can be ranked from stored data without per-title upstream calls on a catalogue of thousands of titles.

## Requirements

### Requirement: Ratings Backfill Step in Each Process Run
Each `stalkeer process` run SHALL, after its rich-metadata backfill, run a TMDB ratings backfill step that stores the TMDB score and vote count of candidate titles in the ratings cache. The step SHALL run automatically, with no flag required to trigger it.

#### Scenario: Step runs after the metadata backfill
- **WHEN** `stalkeer process` runs with TMDB enabled and candidate titles without a stored TMDB score
- **THEN** after the rich-metadata backfill the system SHALL fetch and store the TMDB score of those titles, within the bounds defined by this capability

#### Scenario: Nothing to score
- **WHEN** every candidate title already has a stored TMDB score no older than the refresh age
- **THEN** the step SHALL make no TMDB request and SHALL add no meaningful delay to the run

### Requirement: Backfill Gating
The step SHALL NOT run when TMDB integration is disabled, when no TMDB API key is available, or when the run was started with `--skip-tmdb`.

#### Scenario: Skipped with --skip-tmdb
- **WHEN** `stalkeer process --skip-tmdb` runs
- **THEN** the step SHALL be skipped entirely and no TMDB request SHALL be sent by it

#### Scenario: TMDB disabled
- **WHEN** TMDB integration is disabled in configuration
- **THEN** the step SHALL be skipped and the run SHALL NOT report an error because of it

### Requirement: Candidate Titles
The step SHALL consider the same titles the suggestions consider eligible: matched to a TMDB movie or TV show, with at least one `processed` item and none in a possessed state. A title SHALL be selected when it has no stored TMDB result, or when its stored TMDB result is older than 30 days.

#### Scenario: Owned title is not scored
- **WHEN** a movie has a `downloaded` line
- **THEN** the step SHALL NOT select it

#### Scenario: Title already scored recently
- **WHEN** a candidate's stored TMDB result is 5 days old
- **THEN** the step SHALL NOT request it again

#### Scenario: Stored result is refreshed after 30 days
- **WHEN** a candidate's stored TMDB result is 45 days old
- **THEN** the step SHALL be allowed to refresh it, after all unscored candidates

### Requirement: One Lookup per Title
The step SHALL perform at most one TMDB lookup per title, identified by media type and TMDB id, per run. The several movie lines or TV show episode rows sharing a TMDB id SHALL share that single lookup and a single stored result.

#### Scenario: Series with many episodes
- **WHEN** 40 candidate episode rows share one TMDB id
- **THEN** the step SHALL issue one TMDB lookup for that series

### Requirement: Priority Order
The step SHALL process selected titles in this order: first titles with a `processed` item created within the last 7 days and no stored result, then the remaining unscored titles with the most recently created item first, then titles whose stored result is older than 30 days, oldest result first.

#### Scenario: Recent titles are scored first
- **WHEN** 145 recent titles and 15,000 older titles are unscored and the run's bound allows 2,000 lookups
- **THEN** all 145 recent titles SHALL be scored before any older title

#### Scenario: Backlog is resumed on the next run
- **WHEN** a run stops at its bound with titles left unscored
- **THEN** the next run SHALL continue with the remaining unscored titles without rescoring those already stored

### Requirement: Per-Run Bound
The step SHALL stop when it has attempted a configured maximum number of titles (default 2,000) or has run for a configured time budget (default 10 minutes), whichever comes first, so a large backlog is resolved over several runs and never runs the job into its deadline. Both bounds SHALL be configurable.

#### Scenario: Title cap reached
- **WHEN** 5,000 candidates are unscored and the cap is 2,000
- **THEN** the step SHALL stop after 2,000 attempted titles and leave the rest for later runs

#### Scenario: Time budget reached
- **WHEN** the step has run for the whole time budget before reaching the title cap
- **THEN** the step SHALL stop and the run SHALL continue to its normal completion

### Requirement: TMDB Only
The step SHALL call only TMDB. It SHALL NOT call MDBList and SHALL NOT read, write or invalidate any Rotten Tomatoes value. The stored result SHALL be the same one the per-item ratings lookup would store for the title, so a title shows the same TMDB score on the suggestions page and in the item details.

#### Scenario: MDBList configured
- **WHEN** an MDBList API key is configured and the step runs
- **THEN** no request SHALL be sent to MDBList and existing Rotten Tomatoes values SHALL be unchanged

#### Scenario: Same score as item details
- **WHEN** the step has stored the score of a title and a client then requests the ratings of one of its items within the freshness period
- **THEN** the TMDB score in the response SHALL be the stored one, with no new TMDB lookup

### Requirement: Titles Without Votes
When TMDB reports zero votes for a title, the step SHALL store that outcome as "no data" with its fetch time, so the title is not requested again until its stored result ages out, and SHALL NOT store a score of 0.

#### Scenario: Zero votes
- **WHEN** TMDB returns a title with a vote count of 0
- **THEN** the step SHALL store no score for it and SHALL NOT select it again before its result is older than 30 days

### Requirement: Failure Tolerance
A failed lookup SHALL NOT be stored as "no data", SHALL NOT fail the run, and SHALL be retried by a later run. The step SHALL continue with the next title after a failure, except when TMDB answers with a rate limit or its client stops sending requests, in which case the step SHALL end for this run.

#### Scenario: One lookup fails
- **WHEN** the TMDB lookup of one title fails with a network error
- **THEN** the step SHALL log it, leave that title unscored, and continue with the next title

#### Scenario: TMDB rate limit
- **WHEN** TMDB answers a lookup with a rate-limit error
- **THEN** the step SHALL stop for this run and the run SHALL still complete successfully

### Requirement: Existing Rate Limit Respected
The step SHALL send its requests through the existing TMDB client, honoring its configured request rate, cache and retry behavior, and SHALL NOT add a separate request path.

#### Scenario: Configured rate applies
- **WHEN** the TMDB client is configured with 4 requests per second
- **THEN** the step's lookups SHALL not exceed that rate, alone or together with the rest of the run's TMDB requests

### Requirement: Interruption Safety
Each title's result SHALL be stored as soon as it is fetched, so a run killed by its job deadline keeps everything fetched until then, and the next run does not repeat it.

#### Scenario: Run killed mid-step
- **WHEN** the job is killed after 800 titles of the step were fetched
- **THEN** those 800 stored results SHALL remain and the next run SHALL NOT fetch them again
