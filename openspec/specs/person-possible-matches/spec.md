# Add Person possible matches

## Purpose

Define conservative advisory name-based identity discovery without modifying canonical records.

## Requirements

### Requirement: Conservative identity candidate discovery
The Add Person Possible matches panel SHALL require at least one meaningful
canonical name field before querying candidates. Date, place and relationship
fields SHALL only corroborate or contradict name-based candidates.

#### Scenario: No useful name
- **WHEN** a draft has only a name part or only date/place details
- **THEN** the panel SHALL NOT present a possible duplicate

#### Scenario: Two meaningful names
- **WHEN** two independent recorded name parts match a canonical person,
  allowing bounded name variation and recorded aliases
- **THEN** that person MAY be shown without a matching date or place

#### Scenario: Translated sample name
- **WHEN** a draft uses a sample person's first and last names as displayed in
  the current language
- **THEN** that person SHALL be found in both the People and Geneograph Add
  person dialogs, as with the saved names, without changing the record

#### Scenario: Compound given name typed in the first-name field
- **WHEN** a draft's first-name field holds more than one word, complete or
  still being typed, such as "Oliver Fe" or "Оливер Феликс"
- **THEN** its first word SHALL be compared with the first word of the
  recorded first name, and the match SHALL count as exact only when the
  remaining words begin the recorded middle name or the rest of a recorded
  compound first name
- **AND** a remainder that matches neither SHALL keep the first-name match,
  but not as exact
- **AND** the remaining words SHALL NOT count as a second matching name

#### Scenario: Compound first name on the record
- **WHEN** a canonical person has a compound first name, such as
  "Oliver Felix", and no middle name
- **THEN** a draft first name matching its first word SHALL count as a
  first-name match, and a draft middle name matching the rest SHALL count as
  a middle-name match

#### Scenario: One name with two distinct corroborators
- **WHEN** one name matches, birth day/month agrees, and birthplace agrees
- **THEN** that person MAY be shown despite an unknown birth year

### Requirement: Missing fields are not contradictory
The matcher SHALL read canonical names, structured genealogy dates and saved
Places. An unknown surname, maiden name, date or Place SHALL NOT count as a
conflict. Distinct recorded birth years within five years SHALL be tolerated
as weaker evidence when enough name evidence exists.

#### Scenario: Luna Mabel with different recorded surname completeness
- **WHEN** Luna Mabel Purrington (maiden; surname missing), born in 1999,
  is compared with Luna Mabel Whiskerfield (maiden missing), born in 1998
- **THEN** the existing person SHALL remain an eligible moderate match

### Requirement: Project-scoped and advisory suggestions
Candidate retrieval SHALL be project-scoped, exclude deleted records and
the current edit/connection anchor, and SHALL NOT mutate data. The existing
Open selected and Connect selected flows and relationship validation SHALL
remain authoritative. Search indices SHALL be transient, not project data.

#### Scenario: Connect an existing person
- **WHEN** the user accepts a possible match as a relative
- **THEN** the current relationship validation SHALL run against the
  canonical record without cloning or merging the person

### Requirement: Compact Geneograph match cards
Possible-match cards in the Geneograph Add person dialog SHALL show the
photo, name, dates and place, and SHALL name only the evidence beyond the
name: compatible dates, matching places or a family connection. The People
dialog SHALL continue to list matching names with the other evidence.

#### Scenario: Only the name matches
- **WHEN** a Geneograph candidate has no evidence beyond its name
- **THEN** its card SHALL have no evidence line and no empty space for one

#### Scenario: Name and other evidence match
- **WHEN** a Geneograph candidate also has a compatible date, matching place
  or family connection
- **THEN** its card SHALL list that evidence without the name label

### Requirement: Responsive suggestions
The UI SHALL debounce matching input, preserve form focus and scroll, avoid
unneeded card replacement, and keep selection while the candidate remains
eligible. Candidate retrieval SHALL be separate from matching evaluation so
it can be replaced by SQL-backed retrieval later.

#### Scenario: Change possible-match input

- **WHEN** a user types a name or corroborating field
- **THEN** matching updates after debounce while retaining focus, scroll and an eligible selection
