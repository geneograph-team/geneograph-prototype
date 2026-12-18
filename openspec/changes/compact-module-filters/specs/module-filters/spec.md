## ADDED Requirements

### Requirement: Compact filter selection
Shared filter forms SHALL retain selections across disclosure changes and offer Exact year on year ranges.

#### Scenario: Search for a place
- **WHEN** an empty place search receives focus
- **THEN** unknown places are not suggested by default and remain searchable

#### Scenario: Exact year
- **WHEN** a user selects Exact and supplies a valid year
- **THEN** matching uses the same year for both inclusive bounds

### Requirement: People filter identity
People filters SHALL match localized and canonical given names and show localized relatives.

#### Scenario: Save current criteria
- **WHEN** a user saves active filters
- **THEN** criteria start collapsed and duplicate name feedback appears beside the name field
