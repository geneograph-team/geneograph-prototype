## ADDED Requirements

### Requirement: Valid person biography

Project validation SHALL accept a missing or null biography, or a record holding nonempty plain text, matching supported rich text and a valid timestamp. Other shapes SHALL be rejected.

#### Scenario: Text does not match its formatting

- **WHEN** a draft biography's plain text differs from its rich text
- **THEN** validation reports the biography field and prepares no records
