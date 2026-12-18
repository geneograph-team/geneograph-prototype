## ADDED Requirements

### Requirement: Actionable review
The People queue and inspector SHALL offer contextual correction actions, searchable results and a permanent Dismissed section.

#### Scenario: Compare two people
- **WHEN** a user compares a possible duplicate
- **THEN** the dialog shows both identities, aligned facts, evidence and editing for either record
- **AND** choosing Different people dismisses the finding reversibly without merging records

#### Scenario: Review parental dates
- **WHEN** the user chooses Edit dates for a parent and child
- **THEN** the user can edit either record or manage relationships

### Requirement: Independent parent age rules
The project SHALL support separate warnings for biological parents younger than 14 or older than 50 when the child was born.

#### Scenario: Open older settings
- **WHEN** the combined warning was disabled
- **THEN** both new warnings start disabled
- **AND** earlier dismissals remain effective for unchanged evidence
