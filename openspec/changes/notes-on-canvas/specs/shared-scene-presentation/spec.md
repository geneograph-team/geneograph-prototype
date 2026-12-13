## ADDED Requirements

### Requirement: Notes on boards

A sticky SHALL be able to link to a project note of the same project. The sticky SHALL keep its own text, formatting and title (its object name), which start equal to the note's body and title. Neither record SHALL change the other except through a reviewed sync. The checklist, collections, links and other note data SHALL stay in Notes. Removing the link, deleting the note or exporting the board SHALL leave a board-only sticky with the sticky's own text.

#### Scenario: Add notes from Notes
- **WHEN** a user chooses Add to canvas for one or more notes from the note menu or the Notes bulk toolbar
- **THEN** the shared board chooser and transfer add each missing note as a linked sticky of the default sticky size in a grid beside existing content, in one Undo step
- **AND** notes already on the board are skipped and selected, and archived notes can be added and stay visible

#### Scenario: Add an existing note from the board
- **WHEN** a user chooses Existing note… in the board toolbar's Notes & text menu and saves the note picker
- **THEN** each newly checked note is added as a linked sticky in a grid around the viewport centre, in one Undo step, and the new stickies are selected
- **AND** notes already on the board start checked and are not added again, unchecking one does not remove its sticky, and a board or note that is no longer available changes nothing

#### Scenario: Edit a linked sticky or its note
- **WHEN** a user edits or renames a linked sticky, or edits its note in Notes
- **THEN** only that record changes, and other stickies linked to the note stay as they are
- **AND** the inspector shows Differs from Notes while the title or the formatted content differs, and a linked sticky's title cannot be cleared

#### Scenario: Sync with Notes
- **WHEN** a user opens Sync with Notes from the inspector row or the context menu of a sticky that differs
- **THEN** the review lists the title and the content that differ with both values and their formatting, with no direction chosen
- **AND** applying copies each chosen field in its direction and leaves other fields and note data unchanged, Cancel changes nothing, and a review that is out of date shows the latest values instead of applying
- **AND** one board Undo step restores both records while the note still has the content the sync left, otherwise the step is skipped with a message

#### Scenario: Open or unlink a linked sticky
- **WHEN** a user chooses Open in Notes from a linked sticky's context menu or its Note link in the inspector
- **THEN** the note opens in Notes
- **AND** Make board-only removes the link and keeps the sticky's text and title in one Undo step

#### Scenario: Save a sticky as a note
- **WHEN** a user chooses Save as note for a board-only sticky with content from its context menu or the Note link in its inspector and confirms a title, prefilled with the sticky's own name or its first line, and an optional collection of the project
- **THEN** a note is created in Notes with that title and the sticky content, without a first line that matches the title, and the sticky links to it with the same title and content in one board Undo step
- **AND** empty stickies and linked stickies do not offer the action, a missing title, sticky or collection creates nothing, and Undo unlinks the sticky but leaves the note in Notes

#### Scenario: Delete a linked note
- **WHEN** a user deletes a note that stickies link to
- **THEN** those stickies become board-only with their own text, and the delete confirmation says how many boards keep a copy

#### Scenario: Board files and validation
- **WHEN** a board with a linked sticky is exported as `.ggboard`
- **THEN** the file holds a board-only sticky with the sticky's own text and title, and importing a file never links to a note
- **AND** project validation rejects a `noteRef` on a node other than a sticky or to a missing or other-project note
