# Spec Delta

## MODIFIED Requirements

### Requirement: Bounded Ranking
The ranked suggestions SHALL be limited to the best N titles, taken after ranking, the `type` and `recent` filters and the library exclusion, where N is the effective `suggestions.max_results` (stored override, otherwise the file/env value, default 100). `total` and `total_pages` SHALL describe the bounded set, pagination SHALL operate inside it, and an `offset` at or beyond N SHALL return an empty page. The cap SHALL NOT change the score coverage.

#### Scenario: Large catalogue
- **WHEN** 16,000 titles are ranked and the maximum is 100
- **THEN** `total` SHALL be 100, the 5th page of 20 SHALL hold ranks 81 to 100, and a request with `offset=100` SHALL return no entry

#### Scenario: Excluded titles do not shrink the list
- **WHEN** 10 of the 100 best-ranked titles are in a library
- **THEN** they SHALL be removed and the next ranked titles SHALL take their place so that the list still holds 100 titles

#### Scenario: Fewer titles than the maximum
- **WHEN** only 37 titles are ranked
- **THEN** `total` SHALL be 37

#### Scenario: Maximum changed from the interface
- **WHEN** an override of 40 is stored while the server is running
- **THEN** the next request SHALL report a `total` of at most 40, without a restart

#### Scenario: Maximum above the discoveries window
- **WHEN** the effective maximum is 500, the discoveries window is 300 and 2,000 titles are eligible
- **THEN** the discoveries mode SHALL draw from the 500 best titles and list 500 of them
