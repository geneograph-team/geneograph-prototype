## Why

The Family Tree layout core and the Geneograph tree-import preview lived in three very long functions: `solveElkTree` (1,267 lines, with nine nested functions), `refineElkTreeCentering` (684, with ten nested functions) and `geneoTreeImportPreview` (863). A reviewer could not read one layout stage without the whole solver in view (#711).

## What Changes

- The nested functions of `solveElkTree` become named top-level stages: `collectElkPartnershipGroups`, `selectElkPrimaryPartnerships`, `buildElkTreeGraph`, `flattenElkTreeLayout`, `elkSecondaryJunctionPosition`, `inlineElkTreePartnerships`, `allocateElkUnifiedRails`, `orderElkRailLanes` and `planElkDynamicSpacing`. `solveElkTree` keeps the pass loop and the measurements.
- `buildElkTreeGraph` is split into shell, nodes, connectors, sibling orders, family edges, group order and reservations. `inlineElkTreePartnerships` is split into preparation, partnership routing and child rails.
- The nested functions of `refineElkTreeCentering` become top-level helpers, and its passes become `centerElkAncestorPairs`, `compactElkCollateralGroups`, `protectElkFocusSpine` and `separateElkFocusedParents`.
- `geneoTreeImportPreview` becomes seven stages: projection, people mapping, relation staging, ancestry validation, event projection, patch collection and result indexing.
- Layout coordinates, preview models, issues and performance do not change.

## Impact

- Code: `src/modules/family-tree/tree-elk-model.js`, `src/modules/geneograph/geneograph-tree-review-model.js`.
- Test: `tests/family-tree/test-tree-descendant-rails.cjs` loads `allocateElkUnifiedRails` from its new owner.
- No change to specs, data or callers.
