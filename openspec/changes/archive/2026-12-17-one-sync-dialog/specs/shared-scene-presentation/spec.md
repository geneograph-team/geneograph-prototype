## MODIFIED Requirements

### Requirement: Notes on boards

A sticky SHALL be able to link to a project note of the same project. The sticky SHALL keep its own text, formatting and title (its object name), which start equal to the note's body and title. Neither record SHALL change the other except through a reviewed sync. The checklist, collections, links and other note data SHALL stay in Notes. Removing the link, deleting the note or exporting the board SHALL leave a board-only sticky with the sticky's own text.

#### Scenario: Add notes from Notes
- **WHEN** a user chooses Add to canvas for one or more notes from the note menu or the Notes bulk toolbar
- **THEN** the shared board chooser and transfer add each missing note as a linked sticky of the default sticky size in a grid beside existing content, in one Undo step
- **AND** notes already on the board are skipped and selected, and archived notes can be added and stay visible

#### Scenario: Add an existing note from the board
- **WHEN** a user chooses Existing note… in the board toolbar's Note menu and saves the note picker
- **THEN** each newly checked note is added as a linked sticky in a grid around the viewport centre, in one Undo step, and the new stickies are selected
- **AND** notes already on the board are shown as already added, are not part of the selection and cannot be unchecked there, and a board or note that is no longer available changes nothing

#### Scenario: Edit a linked sticky or its note
- **WHEN** a user edits or renames a linked sticky, or edits its note in Notes
- **THEN** only that record changes, and other stickies linked to the note stay as they are
- **AND** the inspector shows Differs from Notes while the title or the formatted content differs, and a linked sticky's title cannot be cleared

#### Scenario: Sync with Notes
- **WHEN** a user opens Sync from the inspector row or the context menu of a sticky that differs
- **THEN** the shared Sync dialog opens on the sticky and lists the title and the content that differ, with their formatting, the joined arrows between canvas and Notes, and no direction chosen
- **AND** paragraphs line up across the panes in one scroll, a paragraph that differs is tinted on both sides with its differing words highlighted, a paragraph on only one side leaves a gap on the other, and longer stretches of unchanged paragraphs fold into a line that shows them
- **AND** applying copies each chosen field in its direction and leaves other fields and note data unchanged, Cancel changes nothing, and a review that is out of date asks for a refresh instead of applying
- **AND** one board Undo step restores both records while the note still has the content the sync left, otherwise the step is skipped

#### Scenario: Open or unlink a linked sticky
- **WHEN** a user chooses Open in Notes from a linked sticky's context menu or its Note link in the inspector
- **THEN** the note opens in Notes
- **AND** Make board-only asks for confirmation, then removes the link and keeps the sticky's text and title in one Undo step

#### Scenario: Save a sticky as a note
- **WHEN** a user chooses Save as note for a board-only sticky with content from its context menu or the Note link in its inspector and confirms an optional title, suggested from the sticky's own name or the start of its first line, and an optional collection of the project
- **THEN** a note is created in Notes with that title, or none, and all of the sticky content, and the sticky links to it with the same title and content in one board Undo step
- **AND** empty stickies and linked stickies do not offer the action, a missing sticky or collection creates nothing, and Undo unlinks the sticky but leaves the note in Notes
- **AND** from the Sync dialog the action, like linking a place card, opens over Sync, which returns with every choice kept and the sticky shown as linked

#### Scenario: Delete a linked note
- **WHEN** a user deletes a note that stickies link to
- **THEN** those stickies become board-only with their own text, and the delete confirmation says how many boards keep a copy

#### Scenario: Board files and validation
- **WHEN** a board with a linked sticky is exported as `.ggboard`
- **THEN** the file holds a board-only sticky with the sticky's own text and title, and importing a file never links to a note
- **AND** project validation rejects a `noteRef` on a node other than a sticky or to a missing or other-project note

### Requirement: Places on the canvas keep their own details

A place card SHALL keep its own name, alternative names, point and approximate radius, whether canvas-only or linked to a project place. A link SHALL NOT copy data in either direction; only a sync the user reviewed and applied SHALL change the other record.

#### Scenario: Edit a place on the canvas
- **WHEN** a user saves Edit place for a canvas-only or linked card with a valid name and location
- **THEN** only the card changes, in one Undo step, and a linked place in Places is not changed
- **AND** an empty name, an invalid point, or an approximate area without a point or a valid radius is refused with a message at the field

#### Scenario: Exact point or approximate area
- **WHEN** a user opens Edit place on the canvas
- **THEN** the location offers the same Exact point and Approximate area choice as the Places editor, with the radius field in kilometres shown only for an approximate area
- **AND** a card with a radius opens as an approximate area, and saving an exact point stores no radius

#### Scenario: A linked card differs from its place
- **WHEN** the card or the place is edited so that their details differ
- **THEN** neither record is overwritten, the inspector of the card offers to review the differences

#### Scenario: Sync with review
- **WHEN** a user opens Sync for the card, picks a direction for one or more differing fields in the shared Sync dialog and applies it
- **THEN** exactly those fields are copied in the chosen directions, other place data is kept, and one Undo step restores both records
- **AND** no direction is preselected, Cancel changes nothing, a review opened before either record changed asks for a refresh instead of applying, and Undo or Redo is skipped when the place changed in Places since

#### Scenario: Link, change or remove the link
- **WHEN** a canvas-only card or a card with differences is linked to a place
- **THEN** the card keeps its details and shows the differences, while a card without its own edits takes the details of the new place
- **AND** Make canvas-only keeps the card's details, and deleting the card does not delete the place

#### Scenario: The linked place is merged or deleted
- **WHEN** the linked place is merged into another place or deleted in Places
- **THEN** the card keeps its details and links to the kept place, or becomes canvas-only

#### Scenario: Board files
- **WHEN** a canvas is exported as `.ggboard` and imported
- **THEN** each place card keeps its details, and its link only where the project place still has the same short name
- **AND** a file saved without card details takes them from the linked place, or keeps the saved name on a canvas-only card
