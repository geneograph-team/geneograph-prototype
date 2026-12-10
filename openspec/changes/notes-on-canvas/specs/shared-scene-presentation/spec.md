## ADDED Requirements

### Requirement: Notes on boards

A sticky SHALL be able to show a project note of the same project as a live, read-only link. The note SHALL stay the only copy: the sticky shows its title, formatted body and checklist progress, clipped to the sticky, and keeps board-local styling. The note SHALL be edited only in Notes. Removing the link, deleting the note or exporting the board SHALL leave a board-only sticky with the last content.

#### Scenario: Add notes from Notes
- **WHEN** a user chooses Add to canvas for one or more notes from the note menu or the Notes bulk toolbar
- **THEN** the shared board chooser and transfer add each missing note as a linked sticky of the default sticky size in a grid beside existing content, in one Undo step
- **AND** notes already on the board are skipped and selected, and archived notes can be added and stay visible

#### Scenario: Add an existing note from the board
- **WHEN** a user chooses Existing note… in the board toolbar's Notes & text menu and saves the note picker
- **THEN** each newly checked note is added as a linked sticky in a grid around the viewport centre, in one Undo step, and the new stickies are selected
- **AND** notes already on the board start checked and are not added again, unchecking one does not remove its sticky, and a board or note that is no longer available changes nothing

#### Scenario: Open or unlink a linked sticky
- **WHEN** a user double-clicks a linked sticky, presses Enter on it or chooses Open in Notes from its context menu or inspector
- **THEN** the note opens in Notes and the board text is not edited
- **AND** Make board-only copies the current content into the sticky and removes the link in one Undo step

#### Scenario: Save a sticky as a note
- **WHEN** a user chooses Save as note for a board-only sticky with content from its context menu or inspector and confirms a title, prefilled with the first line, and an optional collection of the project
- **THEN** a note is created in Notes with that title and the sticky content, without a first line that matches the title, and the sticky links to it in one board Undo step
- **AND** empty stickies and linked stickies do not offer the action, a missing title, sticky or collection creates nothing, and Undo unlinks the sticky but leaves the note in Notes

#### Scenario: Edit or delete a linked note
- **WHEN** the note's title, body or checklist changes in Notes
- **THEN** every sticky linked to it shows the new content
- **AND** deleting the note first turns those stickies into board-only stickies with the last content, and the delete confirmation says how many boards keep a copy

#### Scenario: Board files and validation
- **WHEN** a board with a linked sticky is exported as `.ggboard`
- **THEN** the file holds a board-only sticky with the note content, and importing a file never links to a note
- **AND** project validation rejects a `noteRef` on a node other than a sticky, to a missing or other-project note, or with stored text
