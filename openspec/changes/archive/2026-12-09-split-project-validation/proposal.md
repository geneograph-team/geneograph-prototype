## Why

Project and board validation guards imports and canonical data, but it lived in four very long functions: `validateSampleData` (1,362 lines), `validateProjectDraft` (743), `validateProjectBoard` (561) and `validateSampleGeneographCollections` (433). Reviewing one collection's rules meant reading the whole function (#710).

## What Changes

- Each function becomes a short orchestrator over one checker per collection or rule group, called in the original order.
- The checkers share one validation context object: the inputs, the record indexes, the error sink (or `warn`) and the shared helpers such as `rejectUnknownFields`, `requireReference` and `validateDate`.
- The per-note and per-board sample checks move to `validateSampleNote` and `validateSampleGeneographBoard`, each split the same way.
- Error and warning text, order and results do not change. `shared/parentage-rules.js` is still the only parentage rule owner.

## Impact

- Code: `src/core/validation.js`, `src/modules/geneograph/geneograph-board-validation.js`.
- No change to the data contract, the specs or the callers.
