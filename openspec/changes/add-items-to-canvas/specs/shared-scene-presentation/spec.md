## ADDED Requirements

### Requirement: Add project items to canvas

People, Family Tree, Albums, Places and Archive SHALL add selected items to an existing or new board through one board chooser and one transfer. Only missing items SHALL be added, beside existing content without moving it, in one Undo step; items already on the board SHALL be skipped and selected. Failure, cancellation or a stale board or source SHALL change nothing.

#### Scenario: Add photos from Albums
- **WHEN** a user chooses Add to canvas for one or more Albums photos from the photo menu, the inspector menu or the selection toolbar
- **THEN** the chooser shows how many photos each board would add and how many are already on it
- **AND** each missing photo becomes an image node referencing the project photo, placed in a grid of at most four columns beside existing content
- **AND** the board opens with the added and already-present photo nodes selected

#### Scenario: Add a place from Places
- **WHEN** a user chooses Add to canvas from a place's menu in the list or the inspector
- **THEN** the place becomes an automatically sized place node referencing the project place, and Open in Places returns to it

#### Scenario: Add Archive images
- **WHEN** a user chooses Add to canvas for an Archive image from its menu or the inspector, or for a selection
- **THEN** each image becomes an image node with an `archive` reference, and Open in Archive returns to the file
- **AND** files that are not images are not added, and a mixed selection says how many items were skipped
- **AND** .ggboard export embeds the image, and deleting the Archive file first turns its board nodes into board-local images, or deletes nothing when the image is unavailable

#### Scenario: Every selected item is already on the board
- **WHEN** all selected items are already on the chosen board
- **THEN** the action opens the board and selects those nodes without adding nodes or history

#### Scenario: Add to canvas cannot complete
- **WHEN** an item is deleted, the board changes while placement runs, or no clear space exists
- **THEN** no board, node or history step is added
