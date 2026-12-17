## ADDED Requirements

### Requirement: Linked records first in shared pickers

Every shared linking picker SHALL open with the records already linked, partly linked or already added in a section at the top, then any suggestions, then all records. A record SHALL move to the linked section as soon as it is ticked and SHALL move back to the list when it is unticked, so each record is listed once. Linked records filed in another folder or category SHALL still appear in the top-level linked section.

#### Scenario: Open a picker in a large project
- **WHEN** a user opens Manage people for a record linked to eight people in a project of thousands
- **THEN** the eight people are listed first under "Linked people" without scrolling or searching

#### Scenario: Fold the linked section
- **WHEN** a user clicks the "Linked people" heading
- **THEN** the linked rows are hidden until the heading is clicked again or the dialog closes, and the heading shows no count

#### Scenario: Untick a linked record
- **WHEN** a user unticks a person in the linked section
- **THEN** the person leaves the linked section at once and is listed again with all records

#### Scenario: Tick a record
- **WHEN** a user ticks a person or an event below the linked section, or in a person's events
- **THEN** it moves to the linked section (or also appears under "Linked events") straight away, before saving, and is not listed a second time below; ticked rows stay neutral and show the tick, with no green fill and no focus ring after a click

#### Scenario: Untick a shared event in Linked events
- **WHEN** an event ticked under two people is unticked in "Linked events"
- **THEN** one click unticks it for both people

#### Scenario: Several files
- **WHEN** a person is linked to some but not all selected files
- **THEN** the person is in the linked section with a half tick and "Partly added"; one click links them to all files and the next unlinks them from all

### Requirement: Event linking by person

The event linking dialog SHALL keep a person list and the selected person's events side by side, and SHALL open on a "Linked events" entry that lists every linked event with the people it belongs to. People with linked events SHALL show how many. Closing with unsaved changes SHALL ask first.

#### Scenario: Open Add events for a note
- **WHEN** a user opens events for a note linked to Daisy's birth
- **THEN** the dialog opens on Linked events showing that birth with Daisy's name, and Daisy's row says "1 linked"

### Requirement: Marking people on an image

Tagging a person on a single viewable Archive image SHALL keep its own dialog, where the user picks a person and marks them on the image. Other files and several files SHALL use the shared people picker.

#### Scenario: Tag a PDF
- **WHEN** a user tags a person on a PDF file
- **THEN** the shared people picker opens with the file's linked people first

### Requirement: One person search for Go to person, Add relative and possible matches

Go to person on the Family Tree and choosing an existing person in Add relative SHALL read people through the project's shared person search, matching names and dates the same way as the people pickers. Go to person SHALL list the best matches first, then by name. Add relative SHALL keep its relationship-aware ranking. The possible-match index of the Add person dialogs SHALL be rebuilt after any edit to people, places or families in the project.

#### Scenario: Rename a person
- **WHEN** a person is renamed or given a new date and Add person is opened again
- **THEN** possible matches use the new name or date

#### Scenario: Type a place in Go to person
- **WHEN** a user types part of a birth or death place, such as "paw" for Pawford, in Go to person
- **THEN** only people whose names contain the words are listed; places stay beside each person as supporting evidence and are never matched
