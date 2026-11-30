# Geneograph person-first sync review

## MODIFIED Requirements

### Requirement: Review preparation and freshness

Sync MAY reuse a detached preview for search, filtering, person navigation and summary display while the board and relevant project revisions remain current. Sync preparation MAY scope canonical baseline snapshots and projected event/reference rebuilds to the board's project and affected relationship closure, index plan lookups per person and relation, allocate sibling runtime transfer IDs lazily upon staging, and update unchanged review UI regions incrementally while preserving the active search input element. A staged decision SHALL be reflected in the next preview. Apply SHALL recompute and validate a fresh plan before any records are written. Automatic suggestions SHALL preserve existing eligibility, ranking and project scope. Preview and cancellation SHALL leave canonical records, board records and review history unchanged. Navigating to another reviewer-visible person SHALL preserve staged transfer ownership and placement. A failed Apply SHALL restore written records in their original collection order and preserve board metadata and review history.

#### Scenario: Search or filter during board sync

- **WHEN** a user types in the board people search box or toggles status/branch filters while Sync is open
- **THEN** only the affected rail chrome and people list are updated, the search input element stays mounted with its current focus, and unrelated preview/detail recomputation is skipped.

#### Scenario: Concurrent canonical edit outside the initially matched set

- **WHEN** a same-project Tree person is modified after Sync opens and the user later selects and previews that person
- **THEN** Sync detects the baseline mismatch, blocks Apply, and preserves existing canonical/board records and undo history.
