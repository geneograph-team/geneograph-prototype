## Owners

| Former file | New files, in load order |
| --- | --- |
| `geneograph-editor-core.js` | `geneograph-toolbar.js`, `geneograph-board-validation.js`, `geneograph-board-dialogs.js`, `geneograph-editor-core.js` (vocabularies, runtime state, image crop), `geneograph-board-records.js`, `geneograph-history-selection.js`, `geneograph-viewport.js`, `geneograph-connection-geometry.js` |
| `geneograph-pickers.js` | `geneograph-place-picker.js`, `geneograph-canvas-handlers.js`, `geneograph-relative-picker.js`, `geneograph-person-matches.js`, `geneograph-person-dialog.js`, `geneograph-image-picker.js` |
| `geneograph-controls.js` | `geneograph-person-controls.js`, `geneograph-bulk-controls.js`, `geneograph-canvas-controls.js`, `geneograph-controls.js` (`bindGeneographEditor`, shadow, pointer and canvas settings), `geneograph-sidebar-controls.js`, `geneograph-keyboard.js` |

## Load safety

Each group splits at top-level declaration boundaries, in the original order, so concatenating a group reproduces the former file, apart from file headers and boundary blank lines. Function hoisting no longer crosses file boundaries. However, the only top-level statements initialize literals or call `createGeneoCanvasRuntime` and `createGeneoPaintRuntime`, which are declared in `geneograph-runtime.js` and load earlier. So no load-time reference changes.

## Tests

`tests/geneograph/geneograph-files.cjs` maps each former file name to its group. Tests that load or slice a former file read the group's concatenated source, so their slices and assertions are unchanged.
