## ADDED Requirements

### Requirement: Import personal notes as biographies

A `NOTE` written directly on an `INDI` record, inline or by reference, SHALL import as that person's biography instead of a Note when no other person, event, place or source uses it. Notes on events, places, families and sources SHALL keep their existing mapping.

#### Scenario: A person has several notes

- **WHEN** a person has more than one such note
- **THEN** they join into one biography in file order, separated by a blank line, with supported formatting kept and web addresses linked

#### Scenario: A note is shared

- **WHEN** a referenced note is also used by another person, event, place or source
- **THEN** it stays one Note linked to each of them

#### Scenario: A note is only a web address

- **WHEN** a personal note qualifies for the URL-only Source mapping
- **THEN** it becomes an online Source linked to the person, not a biography

#### Scenario: Review the import

- **WHEN** the import preview or result is shown
- **THEN** biographies are counted separately from Notes
