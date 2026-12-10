## ADDED Requirements

### Requirement: Add project items to canvas

People, Family Tree and Albums SHALL add selected items to an existing or new board through one board chooser and one transfer. Only missing items SHALL be added, beside existing content without moving it, in one Undo step; items already on the board SHALL be skipped and selected. Failure, cancellation or a stale board or source SHALL change nothing.

#### Scenario: Add photos from Albums
- **WHEN** a user chooses Add to canvas for one or more Albums photos from the photo menu, the inspector menu or the selection toolbar
- **THEN** the chooser shows how many photos each board would add and how many are already on it
- **AND** each missing photo becomes an image node referencing the project photo, placed in a grid of at most four columns beside existing content
- **AND** the board opens with the added and already-present photo nodes selected

#### Scenario: Every selected photo is already on the board
- **WHEN** all selected photos are already on the chosen board
- **THEN** the action opens the board and selects those nodes without adding nodes or history

#### Scenario: Add to canvas cannot complete
- **WHEN** a photo is deleted, the board changes while placement runs, or no clear space exists
- **THEN** no board, node or history step is added
