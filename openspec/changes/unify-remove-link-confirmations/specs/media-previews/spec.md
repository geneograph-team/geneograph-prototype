## ADDED Requirements

### Requirement: Confirmed link removal

Every action that removes a link between two records SHALL ask first in one shared Remove link dialog: a title, the record's name, a box with what is kept in bold and what changes below it, then Cancel and a red confirm button. Confirming SHALL remove only that link; cancelling SHALL change nothing. Family relationship removal, album or collection membership and deletion keep their own dialogs.

#### Scenario: Remove a link
- **WHEN** a user chooses Remove link for a note, file, source, photo, person, place, event or related note linked to another record
- **THEN** the dialog names the record, says that neither record is deleted and where the record stays, and that other links are kept
- **AND** confirming removes only that link and refreshes the list it came from, and Cancel, Close or Escape leave both records unchanged

#### Scenario: Remove a person's main photo link
- **WHEN** the photo being unlinked or untagged is the person's main photo
- **THEN** the box also says that the main photo will be cleared

#### Scenario: Remove a canvas link
- **WHEN** a user removes a canvas card's Family Tree link, makes a linked place or sticky canvas-only, or unlinks a person in Sync
- **THEN** the same layout asks first, the canvas object is kept, and Sync applies the removal only when its changes are applied

#### Scenario: Long names and nested dialogs
- **WHEN** a record's name is long or the confirmation opens over a picker or the photo tagging dialog
- **THEN** the name wraps inside the dialog, and closing the confirmation returns to the dialog underneath with its state kept
