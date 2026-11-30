## Why

Issue #540 identified heavy residual work during Geneograph Board ↔ Family Tree sync review and preparation on large boards (`100` to `1,000+` board people inside a `6,500`-person project). Relation derivation re-scanned `sampleData.families` and linear `relations.some(...)` arrays quadratically, candidate matching scanned the full eligible index on every shortlist tie-break, canonical snapshots cloned records from unrelated projects, high-degree families pre-allocated $O(C^2)$ sibling runtime IDs upfront, preview event projection rebuilt every event across the entire dataset (`~272 ms` per edit) instead of only the touched closure, and UI updates rewrote `.gr-rail` and `.gr-detail` together on search typing, filter clicks, selection changes, and summary toggles.

## What Changes

- **Indexed matching, relations, candidates, and project-scoped snapshot (`src/modules/geneograph/geneograph-tree-review-model.js`):**
  - Cache original eligible candidate order in `people:geneo-match-names` (`order` Map) so shortlist tie-breaking preserves exact candidate order without scanning the full project list per person.
  - Index `geneoReviewAllRelations` via `projectPeopleIndex`, `projectFamilyIndex`, memoized board-person lookups, and Set-based deduplication.
  - Move sibling runtime ID allocation out of `geneoReviewPrepareFamilyIds` into lazy `geneoReviewEnsureSiblingIds` during `geneoTreeImportPreview`.
  - Scope `geneoReviewRecordSnapshotWithDiagnosticsBody` canonical records to `board.projectId` and scope `geneoReviewTreeFamilyCandidates` via `projectFamilyIndex(read).partnerFamilies`.
  - Index collections locally inside `geneoTreeImportPreview` (`projectedPeopleById`, `projectedFamiliesById`, parent/child indexes, lazy live-record lookup), scope `buildSampleEvents` to affected families and member closures for both vital/relationship mutations and `fieldFamilies`, keep canonical diffing project-scoped, and emit `result.index` lookup maps (`errorsByPerson`, `errorsByRelation`, `errorRelationIds`, `operationsByPerson`, `operationsWithConnectionsByPerson`, `stagedPeople`, `relationsById`, `relationsByPerson`).
- **Incremental region-scoped review rendering (`src/modules/geneograph/geneograph-tree-import.js`, `src/modules/geneograph/geneograph-tree-review-relatives.js`):**
  - Consume `plan.index` and `projectFamilyIndex` across `geneoReviewStatus`, `geneoReviewPersonOperations`, `geneoReviewRelations`, and Sync action handlers.
  - Add targeted region rendering (`'railList'`, `'rail'`, `'selection'`, `'summary'`, `'all'`) to `geneoTreeImportRender` / `geneoTreeImportRenderBody`, keeping `<input data-gr-search>` mounted across renders and localizing only replaced subtrees.
- **Verification and documentation:**
  - Add regression coverage in `tests/geneograph/test-sync-optimization.cjs` and document provider/Sync updates in `doc/source-map.md`.

## Impact

- Preserves exact Sync UX, matching eligibility/ranking, opening baseline immutability, rollback/undo guarantees, and direct `file://` compatibility.
- Eliminates quadratic relation matching, unnecessary full-dataset event rebuilds, unrelated-project snapshot cloning, and focus-disrupting full modal DOM rebuilds during search and navigation.
