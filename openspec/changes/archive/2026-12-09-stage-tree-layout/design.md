## Context

The nested functions read many values from the enclosing solver: the people and family indexes, the ancestry order, focus distances, spacing constants and the native path cache. Several stages also reassign shared state across ELK passes.

## Decisions

- **One context object per function.** `solver`, `graphBuild`, `partnershipRouting`, `centering` and `previewBuild` carry the values later stages read. Each stage destructures what it reads and adds what later stages need, as in the validation split (#710).
- **Shared mutable state stays in one place.** The native path cache moves into `nativePathIndex` (`paths`, `byFamily`), and the centering loop's reassigned values (`current`, `layout`, `offsets`, `conflicts`, `shapes` and the pass flags) move into `centeringState`, so every stage sees the same values the closures saw.
- **Original order.** Each stage is a contiguous run of the former statements and is called in the same order. Early returns stay in the orchestrator.
- **Left as is.** `stageGeneoTreePreviewRelations` (395 lines) is still one loop over relations with more than thirty early exits, and `routeElkPartnershipGroups` is 220 lines. Splitting those further changes control flow rather than moving code, so it is left for a separate change. `projectElkTreeOccurrences` was out of scope.

## Verification approach

Outputs were recorded before the change and compared afterwards:

- A recorder wrapped `solveElkTree`, `refineElkTreeCentering` and `geneoTreeImportPreview` in every test context that calls them: 734 calls across 13 test files, including the tree cases. They are identical after normalizing the run's own timestamps, time-based IDs and timing fields. The changed code is fully covered by these runs, and the preview stages are covered as far as the existing review tests reach.
- In the browser, the Whiskerfield project (8 focus people, vertical and horizontal, 16 layouts) and the stress fixture (4 focus people, both orientations, 8 layouts) produce identical layout hashes before and after.
- Performance: the 13 layout test files take 24.5 to 24.8 s before and after, and browser cold and warm layout times match (stress fixture cold 227 ms before, 217 ms after).
