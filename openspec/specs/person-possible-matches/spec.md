# Add Person possible matches

## Purpose

Define conservative advisory name-based identity discovery without modifying canonical records. Names, dates, places, gender and living status are compared by the [shared identity rules](../person-identity-matching/spec.md); this spec defines how much evidence Add person needs.

## Requirements

### Requirement: Conservative identity candidate discovery
The Add Person Possible matches panel SHALL show a person when two typed name
parts match and at least one of them is exact or near, or when one name part
is exact or near and two of these agree: a same-day birth or death date, a
place and a family link to the person being added to. A name being typed SHALL
count as a prefix match from three letters, weaker than any complete match.
Date, place and relationship fields SHALL only corroborate or contradict.

#### Scenario: No useful name
- **WHEN** a draft has only a name part or only date/place details
- **THEN** the panel SHALL NOT present a possible duplicate

#### Scenario: Two meaningful names
- **WHEN** two independent recorded name parts match a canonical person,
  allowing bounded name variation and recorded aliases
- **THEN** that person MAY be shown without a matching date or place

#### Scenario: Surname still being typed
- **WHEN** the project holds Опал Велветпоу and the user types the first name
  Опал and the surname Вел
- **THEN** Опал Велветпоу SHALL be shown, and SHALL stay shown as the surname
  is typed out
- **AND** Ве (two letters), Ола Велветпоу and Опа Вел (no complete name) SHALL
  NOT show the person

#### Scenario: Several people share the prefix
- **WHEN** Опал Велветпоу and Опал Великанова both begin with the typed Опал Вел
- **THEN** both SHALL be shown, the shorter surname first, and a complete
  surname match SHALL rank above any prefix match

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

#### Scenario: Middle name typed in the first-name field
- **WHEN** a draft's first-name field holds only a person's later given name,
  such as "Felix" or "Феликс" for Oliver Felix Whiskerfield, whether it is
  recorded as a middle name or as part of a compound first name
- **THEN** it SHALL count as one matching name, not as exact, and SHALL rank
  below a match on the first name
- **AND** it SHALL NOT count again when the draft's middle name matches the
  recorded middle name

#### Scenario: Gender and living status
- **WHEN** the form's gender is Female, or its living status was chosen as
  Deceased
- **THEN** a recorded male SHALL NOT be shown, and a recorded Living person
  SHALL rank below otherwise equal matches
- **AND** the form's initial Living status SHALL NOT count until chosen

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
- **THEN** the existing person SHALL remain a possible match

### Requirement: Project-scoped and advisory suggestions
Candidate retrieval SHALL be project-scoped, exclude deleted records and
the current edit/connection anchor, and SHALL NOT mutate data. The existing
Open selected and Connect selected flows and relationship validation SHALL
remain authoritative. Search indices SHALL be transient, not project data.

#### Scenario: Connect an existing person
- **WHEN** the user accepts a possible match as a relative
- **THEN** the current relationship validation SHALL run against the
  canonical record without cloning or merging the person

### Requirement: One person form for the tree and the canvas
The Family Tree/People and Geneograph person dialogs SHALL use the same
identity and life event fields, the same possible matches panel and the same
confirmation before unsaved changes are discarded. Each dialog SHALL keep its
own save: Family Tree and People create a project person, Geneograph creates
a person on the canvas only.

#### Scenario: Fields only the project person has
- **WHEN** the Geneograph person dialog is open
- **THEN** photos, files, notes, additional facts and place addresses SHALL stay
  in the project person dialog

#### Scenario: A canvas person with no details
- **WHEN** the user saves a Geneograph person without any details
- **THEN** Geneograph SHALL still accept the person, shown as Unknown

#### Scenario: Close a changed canvas person dialog
- **WHEN** the user closes the Geneograph person dialog after changing a field
- **THEN** it SHALL ask before discarding the changes, and SHALL close without
  asking when nothing was changed or after a save

#### Scenario: Use a possible match
- **WHEN** the user confirms a selected match without adding a relative
- **THEN** Family Tree and People SHALL open that person, and Geneograph SHALL
  add them to the canvas

#### Scenario: Open a match with unsaved changes
- **WHEN** the user opens a match in Family Tree or People after changing the
  form
- **THEN** the app SHALL ask before discarding the changes and SHALL move to
  that person only after the user discards them
- **AND** continuing to edit SHALL keep the form and the current person

### Requirement: Name fields and starting gender
Name fields SHALL follow the order First, Middle / Patronymic, Last, Maiden on
screen and with Tab. Maiden name SHALL be hidden only while the gender is Male
and the field is empty. Add person from Family Tree and People SHALL start with
Unknown gender when no relationship suggests one; Geneograph SHALL start with
the gender chosen in its toolbar.

#### Scenario: Switch to Male after typing a maiden name
- **WHEN** the user types a maiden name and then changes the gender to Male
- **THEN** Maiden name SHALL stay visible with the typed value, and saving SHALL
  store what the field shows

#### Scenario: Save a canvas person of Unknown gender
- **WHEN** the user opens a canvas person with a maiden name and Unknown gender
  and saves without changes
- **THEN** the maiden name SHALL be kept

#### Scenario: Add a child or father on the canvas
- **WHEN** the user adds a child, or a father, to a person on the canvas
- **THEN** the surname SHALL be suggested as in Family Tree (the parent's
  surname, or the child's birth surname for a father) and stay editable

### Requirement: Compact match item with a preview
In both person dialogs a possible match SHALL show only the photo, the name on
one line and the recorded dates, with a preview button on the name row. The
place and the matching evidence SHALL NOT be listed on the item.

#### Scenario: More than three matches
- **WHEN** more than three people qualify
- **THEN** the three best SHALL show with Show more, which reveals up to five
  more in ranked order; a selected match SHALL always stay visible

### Requirement: Preview a possible match
The preview SHALL open over the form and show the person's name, maiden name,
birth, death, parents, partners and children, leaving out empty rows. Rows
compared with the form SHALL be marked as matching or SHALL show the differing
entry; fields left empty in the form SHALL get neither.

#### Scenario: Compare a differing birth year
- **WHEN** the form has the birth year 1947 and the previewed person was born
  on 14 Feb 1946
- **THEN** the birth date row SHALL show the recorded date and, under it, that
  1947 was entered, without a match mark

#### Scenario: Return from the preview
- **WHEN** the user leaves the preview with Back or Escape
- **THEN** the form SHALL keep every entry, its scroll position and its
  selected match, without asking to discard changes

#### Scenario: Use the previewed person
- **WHEN** the user confirms in the preview
- **THEN** that match SHALL be selected and the dialog's own action SHALL run
  with its usual validation: connect as the relative, open the person in Family
  Tree and People, or add them to the canvas

### Requirement: Responsive suggestions
The UI SHALL debounce matching input, preserve form focus and scroll, avoid
unneeded card replacement, and keep selection while the candidate remains
eligible. Candidate retrieval SHALL be separate from matching evaluation so
it can be replaced by SQL-backed retrieval later.

#### Scenario: Change possible-match input

- **WHEN** a user types a name or corroborating field
- **THEN** matching updates after debounce while retaining focus, scroll and an eligible selection
