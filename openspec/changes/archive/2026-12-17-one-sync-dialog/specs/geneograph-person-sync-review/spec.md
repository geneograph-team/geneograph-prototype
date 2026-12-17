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

One Sync dialog SHALL review the people, place cards and note stickies of a canvas against their project records. Its list SHALL group objects as Needs review, Needs a decision, Not linked and In sync, show each object's number of differences, colour place and note icons by type, and offer search and type tabs. The object pane SHALL show Quick sync first, then the object's name and link state, then Details and Family relationships. Opening it from one object SHALL filter the list to that object.

#### Scenario: Review a board

- **WHEN** a user opens Sync from the toolbar
- **THEN** the dialog lists every person, place card and linked or saveable sticky of the canvas, with In sync folded, and opens the first object to review
- **AND** the toolbar Sync button shows how many objects have details that differ from their records

#### Scenario: Open Sync from one object

- **WHEN** a user chooses a sync action in the inspector or context menu of a person, place card or sticky
- **THEN** the dialog opens on that object with a filter chip, and clearing the chip or Show all lists every object again

#### Scenario: Review a place or a note

- **WHEN** a user opens a place card or a sticky in the dialog
- **THEN** only the differing fields are listed, each as two cards labelled Canvas and Places or Notes, with no card chosen
- **AND** choosing a card keeps its value, Quick sync offers Update canvas and Update Places or Update Notes for every field of the object, and an unlinked card offers Link to a place or Save as note

#### Scenario: Review a person

- **WHEN** a user opens a linked person
- **THEN** each differing detail shows a Canvas card and a Family Tree card, and each relative found on only one side shows Add to canvas or Add to Family Tree, which turns into Will be added to canvas or Will be added to Family Tree with Undo
- **AND** a relative whose type or shared parents cannot be inferred shows those choices only after Add is pressed, and Change link, Move link and Unlink sit in the person's menu

#### Scenario: See what a choice changes

- **WHEN** a user chooses a value or a Quick sync side
- **THEN** the kept card shows a check, the other card turns amber with Will change or Will be cleared and shows its old value struck through before the new one, and an arrow between them points at the side that changes
- **AND** the footer counts all changes by the place that changes, and a Quick sync button that would change nothing is unavailable

#### Scenario: Review an unlinked person

- **WHEN** a user opens a person who is not linked
- **THEN** the best eligible match is shown first with Link, followed by Search the Family Tree and Create in Family Tree

## ADDED Requirements

### Requirement: Families created by Sync

A parent, partner or child link between people who are created in the Family Tree by the same Apply SHALL be added with them, without a separate choice. A child drawn under a couple SHALL join one family with both parents: when the Family Tree already holds the child under one of them alone, as after an earlier Sync, that family SHALL gain the other parent and the couple's relationship, and the child SHALL not be left in a second one-parent family. A family made for the couple through their child SHALL take the couple's relationship type and events from the canvas. The toolbar's Sync count SHALL count a linked person whose family differs, as the dialog does.

#### Scenario: Add the parents one at a time

- **WHEN** a user creates a child's mother in the Family Tree, applies, and later creates the father
- **THEN** the child has one Family Tree family with both parents, their canvas relationship and both parentage types

### Requirement: Sync several objects at once

Select multiple SHALL show tick boxes on the objects to review. With two or more objects ticked, Quick sync SHALL offer Update canvas and Update Family Tree (Update project when places or notes are ticked), and each ticked object SHALL show the same value cards and relationship rows as when it is open alone, with how many of its choices are still open. A value picked on a card SHALL override the bulk side for that field only. The chosen side SHALL fill only the fields of the ticked objects that have no choice yet, and SHALL include a relationship between two linked people when its type is clear. Update canvas SHALL keep a relationship line drawn only on the canvas between two linked people as a canvas-only (visual) line in the same place, never delete it and never change the Family Tree for it; a partner line SHALL take its children's lines along, and a line SHALL wait for a decision while the Family Tree relates the child to one of its parents or that link is being added there. Unlinked objects and choices that need a decision SHALL never be filled. Quick sync, alone or for several objects, SHALL never replace a filled value with an empty one, except the death details of a person whose kept status is not Deceased, and a side that would fill nothing SHALL be unavailable.

#### Scenario: An empty value never clears a filled one

- **WHEN** the canvas has no marriage date or middle name and the Family Tree has one, and a user chooses Update Family Tree
- **THEN** the Family Tree keeps its value, and the button is unavailable when every difference is of this kind

#### Scenario: Keep the canvas for several objects

- **WHEN** a user ticks several objects and chooses Update Family Tree
- **THEN** every differing field without a choice takes the canvas value, fields chosen one by one keep their choice, and the footer shows how many objects are selected
- **AND** Apply stays unavailable until a side is chosen, and one Apply writes every object in one Undo step

#### Scenario: Change the side

- **WHEN** a user switches from Update Family Tree to Update canvas, or unticks an object
- **THEN** only the choices the bulk side filled change or are cleared

#### Scenario: Objects that need a person's decision

- **WHEN** a ticked person is not linked, has two possible matches, or a relationship would need a family or break parentage rules
- **THEN** it is left for review one by one and nothing is created or linked in bulk

#### Scenario: Update canvas for a line drawn only on the canvas

- **WHEN** two linked people are joined by a parent, partner or sibling line on the canvas that the Family Tree does not have, and a user chooses Update canvas
- **THEN** the line stays where it is as a canvas-only line, the row reads "Will stay on canvas only", and Apply changes no Family Tree record
- **AND** a partner line whose child the Family Tree already links to one of the parents is left for review one by one
