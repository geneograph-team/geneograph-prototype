## ADDED Requirements

### Requirement: Places on the canvas keep their own details

A place card SHALL keep its own name, alternative names, point and approximate radius, whether canvas-only or linked to a project place. A link SHALL NOT copy data in either direction; only a sync the user reviewed and applied SHALL change the other record.

#### Scenario: Edit a place on the canvas
- **WHEN** a user saves Edit place for a canvas-only or linked card with a valid name and location
- **THEN** only the card changes, in one Undo step, and a linked place in Places is not changed
- **AND** an empty name, an invalid point or a radius without a point is refused with a message at the field

#### Scenario: A linked card differs from its place
- **WHEN** the card or the place is edited so that their details differ
- **THEN** neither record is overwritten, the card shows an attention mark and its inspector offers to review the differences

#### Scenario: Sync with review
- **WHEN** a user opens the review, picks a direction for one or more differing fields and applies it
- **THEN** exactly those fields are copied in the chosen directions, other place data is kept, and one Undo step restores both records
- **AND** no direction is preselected, Cancel changes nothing, a review opened before either record changed is refreshed instead of applied, and Undo or Redo is skipped with a message when the place changed in Places since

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
