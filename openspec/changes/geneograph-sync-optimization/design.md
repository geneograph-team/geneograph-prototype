## Design Summary

### 1. Opening Baseline and Matching Shortlist
- Canonical baseline collections (`people`, `families`, `events`, `archiveFiles`, `notes`, `sourceLinks`) are filtered to `board.projectId` in `geneoReviewRecordSnapshotWithDiagnosticsBody` before cloning. Live validation reads (`read(key, id)`) compare against those original baseline clones using lazy per-collection ID maps (`liveRecord`), preserving detection of edits made after opening Sync for both initially matched and later-selected candidates.
- `people:geneo-match-names` records insertion position in `eligible` (`order` Map) alongside `display` and `first` buckets, so shortlist sorting preserves identical candidate order in $O(k \log k)$.

### 2. Relation Derivation and Lazy Sibling IDs
- `geneoReviewAllRelations` reads `projectPeopleIndex` and `projectFamilyIndex`, resolves board people lazily with memoization, and deduplicates `sibling`, `partner`, and `child` descriptors via `Set` keys instead of `Array.prototype.some` + array sorting.
- `geneoReviewPrepareFamilyIds` no longer pre-allocates $O(C^2)$ sibling connection/family IDs when opening a draft. Instead, `geneoReviewEnsureSiblingIds(draft, relation)` lazily initializes deterministic IDs in `draft.treeConnectionIds` and `draft.treeSubsetFamilyIds` when a tree sibling transfer is previewed, keeping IDs stable across repeated previews.

### 3. Indexed Preview and Closure-Scoped Event Projection
- Inside `geneoTreeImportPreview`, project-scoped `projected.people` and `projected.families` are indexed into parent/child/ID maps maintained across `appendRecord`, `writableRecord`, and relationship child additions.
- Biological parent conflict checks inspect only `projectedFamiliesByChild.get(child)` for touched or field-edited families rather than rescanning all project families.
- `buildSampleEvents` is invoked with deep-cloned copies of only the affected family and member closure (`touchedPeople` + `touchedFamilies` + connected families/members, or `fieldFamilies` + their partners), while `projected.events`, `projected.archiveFiles`, `projected.notes`, and `projected.sourceLinks` are filtered to `draft.projectId` and merged cleanly.

### 4. Plan Indexes and Region-Scoped DOM Updates
- `geneoTreeImportPreview` attaches `result.index` (`errorsByPerson`, `errorsByRelation`, `errorRelationIds`, `operationsByPerson`, `operationsWithConnectionsByPerson`, `stagedPeople`, `relationsById`, `relationsByPerson`) so rail rows, detail cards, and operation summaries query per-person/per-relation data in $O(1)$.
- `geneoTreeImportRender(reusePlan, action, region)` dispatches `'railList'` (search input), `'rail'` (filter menu/chips), `'selection'` (rail active selection + detail + chrome), `'summary'` (`[data-gr-changes]`), or `'all'` (preserving the mounted `<input data-gr-search>` DOM node whenever `.gr-rail` already exists).
