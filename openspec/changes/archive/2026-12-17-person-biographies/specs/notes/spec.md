## ADDED Requirements

### Requirement: Link web addresses in notes

Web addresses in text pasted into a Note SHALL become links, by the same rule as biographies, without changing the text. Typed addresses stay as typed.

#### Scenario: Paste a web address into a note

- **WHEN** a user pastes text containing an http, https or www address into a Note
- **THEN** the address becomes a link, trailing punctuation stays outside it, and existing links are kept

### Requirement: Biographies behind the Record type filter

Notes SHALL list only notes by default. A Record type filter SHALL offer Notes only, Biographies only, or Notes and biographies, in All notes. Biographies SHALL NOT count as notes or take bulk, favourite, archive or collection actions.

#### Scenario: List biographies

- **WHEN** a user includes biographies and searches or filters by person
- **THEN** biographies match on the person's name or the text, and on their own person

#### Scenario: Filter by something a biography does not have

- **WHEN** a place, source, collection or connection filter is active
- **THEN** no biography is listed

#### Scenario: Open a biography

- **WHEN** a user opens a biography row
- **THEN** the pane shows the person, Open profile and the editable biography
