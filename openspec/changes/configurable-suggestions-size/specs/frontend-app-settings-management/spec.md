# Spec Delta

## ADDED Requirements

### Requirement: Suggestions Settings Card
The "Avancé" tab SHALL show a "Suggestions" card with one numeric field for the number of titles ranked on the Suggestions page. The field SHALL follow the same origin, save, discard and reset behaviour as the other settings fields, and SHALL be counted in the tab's override badge.

#### Scenario: Saving a new size
- **WHEN** the user types 50 in the field and confirms the save action
- **THEN** the field SHALL show 50 with the "Interface" origin, and the Suggestions page SHALL rank at most 50 titles the next time it is opened

#### Scenario: Refused value
- **WHEN** the user saves 0
- **THEN** the card SHALL show an error message and keep the change pending

#### Scenario: Finding the setting
- **WHEN** the user types "suggestions" in the settings search while on the "Avancé" tab
- **THEN** the "Suggestions" card SHALL be displayed
