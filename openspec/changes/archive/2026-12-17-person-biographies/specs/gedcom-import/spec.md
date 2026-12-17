## ADDED Requirements

### Requirement: Keep imported notes as notes

Every GEDCOM `NOTE` that imports as its own record SHALL stay a Note, including one written directly on an `INDI` record and one that holds only a web address. The importer SHALL NOT join Notes, convert them to Sources, or write them to a person's biography. Web addresses in a Note SHALL become links without changing its text.

#### Scenario: A person has several notes

- **WHEN** an `INDI` record has more than one `NOTE`
- **THEN** each becomes a separate Note linked to that person, and the biography stays empty

#### Scenario: A note is only a web address

- **WHEN** the whole text of a `NOTE` on a person, event or place is a web address
- **THEN** it becomes a Note with that address as its linked text, linked to the same records, and no Source is created

#### Scenario: A note is shared

- **WHEN** several records refer to one note record
- **THEN** it stays one Note linked to each of them

## REMOVED Requirements

### Requirement: Normalize URL-only notes as online Sources

**Reason**: The founder asked for one simple rule; notes that turn into Sources are confusing.
**Migration**: None. Such notes import as Notes; existing projects are unchanged.
