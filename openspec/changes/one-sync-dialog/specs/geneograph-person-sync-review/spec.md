## MODIFIED Requirements

### Requirement: Review preparation and freshness

Sync SHALL preserve fresh detached review and atomic Apply semantics while allowing compatible preparation reuse.

#### Scenario: Prepare and apply a Sync review

- **WHEN** the user searches, stages choices, navigates or applies the review
- **THEN** the following rules apply:

    Sync MAY reuse a detached preview for search, filtering, person navigation and summary display while the board and relevant project revisions remain current. Sync SHALL copy a canonical record for later comparison when the review first reads it, so opening does not copy the whole project. A record first read after the project's people, families, events, files, notes or sources changed SHALL count as changed. A place or note whose canvas card or project record changed since the review read it SHALL block Apply until the review is refreshed. Sync preparation MAY scope projected event/reference rebuilds to the board's project and affected relationship closure, index plan lookups per person and relation, allocate sibling runtime transfer IDs lazily upon staging, and update unchanged review UI regions incrementally while preserving the active search input element. A staged decision SHALL be reflected in the next preview. Apply SHALL recompute and validate a fresh plan before any records are written. Automatic suggestions SHALL preserve existing eligibility, ranking and project scope. Preview and cancellation SHALL leave canonical records, board records and review history unchanged. Navigating to another reviewer-visible person SHALL preserve staged transfer ownership and placement. A failed Apply SHALL restore written records in their original collection order and preserve board metadata and review history.

#### Scenario: Search or filter during board sync

- **WHEN** a user types in the search box, switches the object type or toggles the family branch filter while Sync is open and the cached plan remains compatible
- **THEN** only the affected rail chrome and object list are updated, the search input element stays mounted with its current focus, and unrelated preview/detail recomputation is skipped.

#### Scenario: Regional refresh discovers an invalid plan

- **WHEN** a regional presentation refresh rebuilds an incompatible plan
- **THEN** all dependent review regions, summary, errors, Refresh and Apply readiness reflect the new plan while the connected search input is retained
- **AND** dismissing the filter menu removes it and resets its expanded state.

#### Scenario: Concurrent canonical edit outside the initially matched set

- **WHEN** a same-project Tree person is modified after Sync opens and the user later selects and previews that person
- **THEN** Sync detects the baseline mismatch, blocks Apply, and preserves existing canonical/board records and undo history.

### Requirement: Person-first sync review

One Sync dialog SHALL review the people, place cards and note stickies of a canvas against their project records. Its list SHALL group objects as To review, Needs a decision, Not linked and In sync, show each object's number of differences, and offer search and type tabs. Opening it from one object SHALL filter the list to that object.

#### Scenario: Review a board

- **WHEN** a user opens Sync from the toolbar
- **THEN** the dialog lists every person, place card and linked or saveable sticky of the canvas, with In sync folded, and opens the first object to review
- **AND** the toolbar Sync button shows how many objects have details that differ from their records

#### Scenario: Open Sync from one object

- **WHEN** a user chooses a sync action in the inspector or context menu of a person, place card or sticky
- **THEN** the dialog opens on that object with a filter chip, and clearing the chip or Show all lists every object again

#### Scenario: Review a place or a note

- **WHEN** a user opens a place card or a sticky in the dialog
- **THEN** only the differing fields are listed as rows of field name, canvas value, a joined → ← choice and project value, with no direction chosen
- **AND** the value that will change shows the incoming value with the old one struck through, and an unlinked card offers Link to a place or Save as note

## ADDED Requirements

### Requirement: Sync several objects at once

With two or more objects ticked, Sync SHALL offer Keep canvas and Keep project. The chosen side SHALL fill only the fields of the ticked objects that have no choice yet, and SHALL include a relationship between two linked people when its type is clear. Unlinked objects and choices that need a decision SHALL never be filled.

#### Scenario: Keep the canvas for several objects

- **WHEN** a user ticks several objects and chooses Keep canvas
- **THEN** every differing field without a choice takes the canvas value, fields chosen one by one keep their choice, and the footer shows how many objects are selected
- **AND** Apply stays unavailable until a side is chosen, and one Apply writes every object in one Undo step

#### Scenario: Change the side

- **WHEN** a user switches from Keep canvas to Keep project, or unticks an object
- **THEN** only the choices the bulk side filled change or are cleared

#### Scenario: Objects that need a person's decision

- **WHEN** a ticked person is not linked, has two possible matches, or a relationship would need a family or break parentage rules
- **THEN** it is left for review one by one and nothing is created or linked in bulk
