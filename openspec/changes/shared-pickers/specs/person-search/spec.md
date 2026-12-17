## ADDED Requirements

### Requirement: Linked records first in shared pickers

Every shared linking picker SHALL open with the records already linked, partly linked or already added in a section at the top with a count, then any suggestions, then all records. Section membership SHALL be fixed when the dialog opens and recalculated only when the search or filters change, never when a row is ticked. Linked records filed in another folder or category SHALL still appear in the top-level linked section.

#### Scenario: Open a picker in a large project
- **WHEN** a user opens Manage people for a record linked to eight people in a project of thousands
- **THEN** the eight people are listed first under "Linked people · 8" without scrolling or searching

#### Scenario: Untick a linked record
- **WHEN** a user unticks a person in the linked section
- **THEN** the row stays where it is, unticked, until the dialog is closed or the search changes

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
