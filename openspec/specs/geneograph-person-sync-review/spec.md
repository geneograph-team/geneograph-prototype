# Geneograph person-first sync review

## Purpose

Define person-first review, preview freshness, explicit transfers and atomic Board ↔ Tree synchronization.

## Requirements

### Requirement: Review preparation and freshness

Sync SHALL preserve fresh detached review and atomic Apply semantics while allowing compatible preparation reuse.

#### Scenario: Prepare and apply a Sync review

- **WHEN** the user searches, stages choices, navigates or applies the review
- **THEN** the following rules apply:

    Sync MAY reuse a detached preview for search, filtering, person navigation and summary display while the board and relevant project revisions remain current. Sync SHALL copy a canonical record for later comparison when the review first reads it, so opening does not copy the whole project. A record first read after the project's people, families, events, files, notes or sources changed SHALL count as changed. Sync preparation MAY scope projected event/reference rebuilds to the board's project and affected relationship closure, index plan lookups per person and relation, allocate sibling runtime transfer IDs lazily upon staging, and update unchanged review UI regions incrementally while preserving the active search input element. A staged decision SHALL be reflected in the next preview. Apply SHALL recompute and validate a fresh plan before any records are written. Automatic suggestions SHALL preserve existing eligibility, ranking and project scope. Preview and cancellation SHALL leave canonical records, board records and review history unchanged. Navigating to another reviewer-visible person SHALL preserve staged transfer ownership and placement. A failed Apply SHALL restore written records in their original collection order and preserve board metadata and review history.

#### Scenario: Search or filter during board sync

- **WHEN** a user types in the board people search box or toggles status/branch filters while Sync is open and the cached plan remains compatible
- **THEN** only the affected rail chrome and people list are updated, the search input element stays mounted with its current focus, and unrelated preview/detail recomputation is skipped.

#### Scenario: Regional refresh discovers an invalid plan

- **WHEN** a regional presentation refresh rebuilds an incompatible plan
- **THEN** all dependent review regions, summary, errors, Refresh and Apply readiness reflect the new plan while the connected search input is retained
- **AND** dismissing the filter menu removes it and resets its expanded state.

#### Scenario: Concurrent canonical edit outside the initially matched set

- **WHEN** a same-project Tree person is modified after Sync opens and the user later selects and previews that person
- **THEN** Sync detects the baseline mismatch, blocks Apply, and preserves existing canonical/board records and undo history.

### Requirement: Person-first sync review

The sync dialogue SHALL default to people represented on the board and pin the active person separately from review-status groups.

#### Scenario: Review a board

- **WHEN** a user opens board sync
- **THEN** the selected person is pinned and the remaining board people are grouped by review status.

### Requirement: Explicit field transfers

The sync dialogue SHALL stage only the selected fields for existing relationships and apply them alongside explicitly selected identity or connection changes.

#### Scenario: Copy one differing field

- **WHEN** a user stages a relationship field transfer and applies it
- **THEN** only that field changes on the destination and unrelated relationship attributes and events are preserved.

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
