## ADDED Requirements

### Requirement: Notes on boards

A sticky SHALL be able to show a project note of the same project as a live link. The note SHALL stay the only copy: the sticky shows its formatted body, clipped to the sticky, its object name is the note title, the checklist stays in Notes, and the sticky keeps board-local styling. Board edits of the body or name SHALL change the note as board Undo steps. Removing the link, deleting the note or exporting the board SHALL leave a board-only sticky with the last body, named after the note.

#### Scenario: Add notes from Notes
- **WHEN** a user chooses Add to canvas for one or more notes from the note menu or the Notes bulk toolbar
- **THEN** the shared board chooser and transfer add each missing note as a linked sticky of the default sticky size in a grid beside existing content, in one Undo step
- **AND** notes already on the board are skipped and selected, and archived notes can be added and stay visible

#### Scenario: Add an existing note from the board
- **WHEN** a user chooses Existing note… in the board toolbar's Notes & text menu and saves the note picker
- **THEN** each newly checked note is added as a linked sticky in a grid around the viewport centre, in one Undo step, and the new stickies are selected
- **AND** notes already on the board start checked and are not added again, unchecking one does not remove its sticky, and a board or note that is no longer available changes nothing

#### Scenario: Edit a linked note on the board
- **WHEN** a user edits a linked sticky's text on the board or in its inspector, or renames the sticky
- **THEN** the note body or title changes in Notes and on every board, in one board Undo step, and unformatted text stays a plain note body
- **AND** Undo and Redo restore the note only while it still has the content that edit left, otherwise the step is skipped with a message, and an empty name keeps the title

#### Scenario: Open or unlink a linked sticky
- **WHEN** a user chooses Open in Notes from a linked sticky's context menu or its Note link in the inspector
- **THEN** the note opens in Notes
- **AND** Make board-only copies the current body into the sticky, names it after the note and removes the link in one Undo step

#### Scenario: Save a sticky as a note
- **WHEN** a user chooses Save as note for a board-only sticky with content from its context menu or the Note link in its inspector and confirms a title, prefilled with the sticky's own name or its first line, and an optional collection of the project
- **THEN** a note is created in Notes with that title and the sticky content, without a first line that matches the title, and the sticky links to it in one board Undo step and takes the note title as its name
- **AND** empty stickies and linked stickies do not offer the action, a missing title, sticky or collection creates nothing, and Undo unlinks the sticky but leaves the note in Notes

#### Scenario: Edit or delete a linked note
- **WHEN** the note's title or body changes in Notes
- **THEN** every sticky linked to it shows the new body and name
- **AND** deleting the note first turns those stickies into board-only stickies with the last body, named after the note, and the delete confirmation says how many boards keep a copy

#### Scenario: Board files and validation
- **WHEN** a board with a linked sticky is exported as `.ggboard`
- **THEN** the file holds a board-only sticky with the note body, named after the note, and importing a file never links to a note
- **AND** project validation rejects a `noteRef` on a node other than a sticky, to a missing or other-project note, or with stored text or a name
