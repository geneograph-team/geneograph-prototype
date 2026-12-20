# Geneograph person-first sync review

## Purpose

Define person-first review, preview freshness, explicit transfers and atomic Board ↔ Tree synchronization.

## Requirements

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

#### Scenario: Two stickies sync to one note
- **WHEN** two stickies linked to the same note each send a different field to Notes in one Sync
- **THEN** the note gets both fields, and links that Sync's own Family Tree changes removed from the note stay removed

#### Scenario: Undo after a linked record is deleted
- **WHEN** a person, photo, Archive image, Place or note linked from a canvas is deleted
- **THEN** that canvas's Undo and Redo history is cleared, so no step brings back a link to the deleted record
- **AND** undoing a Sync that added a person is refused while the project's default person, a link, a review dismissal or any other record still refers to that person, and a failed Undo leaves every record as it was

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
- **AND** in a note's text comparison, a click on either side's heading or text chooses that side, while selecting text, following a link or pressing Show unchanged chooses nothing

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
- **THEN** Add to Family Tree and Link sit beside the person's name, in that order, and Link opens the Family Tree person picker
- **AND** the best eligible match is shown under the name with Link to that person, and a person without a first name or surname gets no Add to Family Tree and is told to add one

#### Scenario: Link an unlinked relative

- **WHEN** a relative found only on the canvas has no Family Tree match and would be added as a new person
- **THEN** Link sits beside Add to Family Tree in the relative's row and opens the Family Tree person picker, with no separate line saying the relative will be added as a new person
- **AND** a relative with a suggested match or several equal matches keeps its line under the row

#### Scenario: A choice blocks Apply

- **WHEN** a staged choice fails validation, such as a parent who would give a child a third biological parent or two of one sex
- **THEN** a banner above the footer says that the changes can't be applied yet and gives the reason, and Apply stays unavailable and is described by the banner
- **AND** when the problem belongs to a relationship, that row is highlighted with the reason beside it, its person is marked Needs resolution, and Show the problem opens the person and moves to the row
- **AND** a problem no single relationship caused, such as a cycle, stays in the banner only, and the banner goes away once the choice is undone or changed

### Requirement: Explicit field transfers

The sync dialogue SHALL stage only the selected fields for existing relationships and apply them alongside explicitly selected identity or connection changes.

#### Scenario: Copy one differing field

- **WHEN** a user stages a relationship field transfer and applies it
- **THEN** only that field changes on the destination and unrelated relationship attributes and events are preserved.

### Requirement: Automatic Family Tree person suggestions
For a board relative not yet linked, Sync SHALL suggest a Family Tree person
only on an exact name under the [shared identity rules](../person-identity-matching/spec.md):
the full display name, the first and last name, or the first name with a
compatible birth date. A gender conflict, a different living status, or a
birth or death date that cannot be the same day SHALL block the suggestion.
People with more matching relatives SHALL rank first.

#### Scenario: Exact names
- **WHEN** names are compared for a suggestion
- **THEN** the saved name and the name shown in the current language SHALL
  count, with accents and ё folded, but not alternative names

#### Scenario: Two equally good people
- **WHEN** two Family Tree people called Mary Smith rank equally for a board
  relative Mary Smith
- **THEN** Sync SHALL suggest neither, SHALL say that two people match, and
  SHALL let the user choose one or create a new person

#### Scenario: Names in two scripts
- **WHEN** the board relative is Опал Велветпоу and the Family Tree person is
  Opal Velvetpaw with a saved Latin name
- **THEN** Sync SHALL NOT suggest that person automatically

### Requirement: Relative placement for newly admitted board cards

Sync SHALL plan and validate relative placement at Apply time using current review choices and board anchors.

#### Scenario: Place new relative cards

- **WHEN** an approved Sync review admits new cards around existing relatives
- **THEN** the following rules apply:

    At Apply time (and never during interactive review toggles), Sync SHALL plan positions for newly admitted relative cards around their fixed existing board anchors using the shared ELK Layered service while binding the async plan to current board/project revisions, review choices, and modal cancellation state. Sync SHALL revalidate final snapped coordinates and card dimensions against `±GENEO_WORLD_LIMIT` and all visible obstacles before admitting cards, discard stale or cancelled async applies without committing partial records, and fall back safely to validated deterministic per-card anchor placement on solver failure or unavailable ELK room for a still-current draft.

#### Scenario: Apply approved Tree-to-board relative additions

- **WHEN** Sync Apply admits one or more missing relative cards onto an existing board
- **THEN** existing anchor cards remain at their original positions while newly admitted cards are arranged coherently near their anchors without overlapping existing visible obstacles.

#### Scenario: Add a partner of a person whose children are on the board

- **WHEN** Sync Apply adds a Tree partner of a board person, or a Tree parent of a board child, and that couple's children are already on the board under the person alone
- **THEN** the one-parent board family that holds only that Tree family's children becomes the couple's family: the children keep their cards, their lines start from the couple, both parents record the Tree parentage type, and Undo restores the one-parent family in one step
- **AND** the new partner stands beside the person in the same row, on the side of the couple's children already on the board; without such children a wife stands right of her husband and a husband left of his wife, and a further partner takes the other side.

### Requirement: Families created by Sync

A parent, partner or child link between people who are created in the Family Tree by the same Apply SHALL be added with them, without a separate choice. A child drawn under a couple SHALL join one family with both parents. A family made for the couple through their child SHALL take the couple's relationship type and events from the canvas. The toolbar's Sync count SHALL count a linked person whose family differs, as the dialog does.

#### Scenario: Add the parents one at a time

- **WHEN** a user creates a child's mother in the Family Tree, applies, and later creates the father
- **THEN** the child has one Family Tree family with both parents, their canvas relationship and both parentage types

#### Scenario: The Family Tree already holds the child under one parent

- **WHEN** a child is drawn under a couple and the Family Tree already holds the child under one of them alone, as after an earlier Sync
- **THEN** that family SHALL gain the other parent and the couple's relationship
- **AND** the child SHALL NOT be left in a second one-parent family

### Requirement: Sync several objects at once

Select multiple SHALL show tick boxes on the objects to review. With two or more objects ticked, Quick sync SHALL offer Update canvas and Update Family Tree (Update project when places or notes are ticked). A value picked on a card SHALL override the bulk side for that field only.

#### Scenario: Tick several objects

- **WHEN** a user ticks two or more objects
- **THEN** each SHALL show the same value cards and relationship rows as when it is open alone, with how many of its choices are still open

### Requirement: Quick sync fills only open choices

The chosen side SHALL fill only the fields of the ticked objects that have no choice yet, and SHALL include a relationship between two linked people when its type is clear. Unlinked objects and choices that need a decision SHALL never be filled. Quick sync, alone or for several objects, SHALL never replace a filled value with an empty one, except the death details of a person whose kept status is not Deceased, and a side that would fill nothing SHALL be unavailable.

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

### Requirement: Update canvas keeps lines drawn only on the canvas

Update canvas SHALL keep a relationship line drawn only on the canvas between two linked people as a canvas-only (visual) line in the same place, never delete it and never change the Family Tree for it. A partner line SHALL take its children's lines along, and a line SHALL wait for a decision while the Family Tree relates the child to one of its parents or that link is being added there.

#### Scenario: Update canvas for a line drawn only on the canvas

- **WHEN** two linked people are joined by a parent, partner or sibling line on the canvas that the Family Tree does not have, and a user chooses Update canvas
- **THEN** the line stays where it is as a canvas-only line, the row reads "Will stay on canvas only", and Apply changes no Family Tree record
- **AND** a partner line whose child the Family Tree already links to one of the parents is left for review one by one
