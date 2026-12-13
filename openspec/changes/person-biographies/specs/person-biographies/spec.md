## ADDED Requirements

### Requirement: One biography per person

A person SHALL have at most one untitled rich-text biography, kept on the person record and shown under the person's current name. It SHALL NOT be a note or convert to one.

#### Scenario: Clear or delete

- **WHEN** a user removes all biography text, or deletes the person
- **THEN** the biography no longer exists and views show the empty state or no entry

### Requirement: Biography in the Profile and person panel

The Profile SHALL show the whole biography above Connected records, and the person panel SHALL show it directly above Timeline. An empty biography SHALL offer a Write action.

#### Scenario: Read a biography

- **WHEN** a user opens a person with a biography
- **THEN** the formatted text is shown and its links open without entering edit mode

### Requirement: Edit a biography in place

A biography SHALL be edited where it is read, with Notes formatting, Undo and Redo, and SHALL be saved as the user types. The editor SHALL sit on its card without an inner frame.

#### Scenario: Paste a web address

- **WHEN** a user pastes text containing an http, https or www address
- **THEN** the address becomes a link, without trailing punctuation

#### Scenario: Finish editing

- **WHEN** a user chooses Done or opens another module
- **THEN** the typed text is already saved and the editor closes
