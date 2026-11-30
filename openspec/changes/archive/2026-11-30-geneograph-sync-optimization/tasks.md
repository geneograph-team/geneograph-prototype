## Tasks

- [x] Optimize `geneoReviewMatchNames`, `geneoReviewAllRelations`, `geneoReviewTreeFamilyCandidates`, lazy sibling IDs (`geneoReviewEnsureSiblingIds`), and project-scoped snapshot cloning in `src/modules/geneograph/geneograph-tree-review-model.js`
- [x] Index collections inside `geneoTreeImportPreview`, scope `buildSampleEvents` rebuilds and canonical diffs to `draft.projectId` and touched closures, and attach `result.index` lookup maps
- [x] Update `src/modules/geneograph/geneograph-tree-review-relatives.js` and `src/modules/geneograph/geneograph-tree-import.js` to consume `plan.index` and `projectFamilyIndex` and perform region-scoped incremental DOM updates (`railList`, `rail`, `selection`, `summary`, `all`)
- [x] Add regression coverage in `tests/geneograph/test-sync-optimization.cjs` and update `doc/source-map.md`
- [x] Verify matched Node benchmarks (`Board[0]`/`Board[3]`/`Board[4]`), Geneograph/core regression tests, localization catalog, `openspec validate`, and founder browser QA (`geneograph-application-performance (4).json`, direct `file://` QA waived by founder)
