## Why

`geneograph-editor-core.js` (6,063 lines), `geneograph-pickers.js` (5,960) and `geneograph-controls.js` (4,506) each mixed several owners, such as the toolbar, record normalization, history, viewport, connection geometry, every picker and every binder. That made each review a whole-file read.

## What Changes

The three files become 20 classic scripts, each named for the responsibility it owns. Each group stays at its former position in `src/index.html`, and code moves in its original order without edits. Editor behavior is unchanged, so this change has no delta specs.

## Non-goals

- No rewrite of `bindGeneographEditor` or `bindGeneographPersonCardControls`. Per the #309 Stage 3 review, they move whole.
- No change to scoped history snapshots, sync-history entries, paint draft checks or menu lifecycle.
