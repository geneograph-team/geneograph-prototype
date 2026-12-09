## Implementation

- [x] Split the three files at declaration boundaries into 20 owner files. Update `src/index.html`.
- [x] Route the 16 tests that load or slice the former files through `tests/geneograph/geneograph-files.cjs`.
- [x] Update the source map, the localization owner reference and the register locations.

## Verification

- [x] Each group's concatenation equals its former file, ignoring headers and blank lines.
- [x] The only top-level statements are literals or calls to earlier runtime factories.
- [x] The maintained gesture, pencil/paint, marquee, retained selection, editor responsiveness, zoom, sync and picker tests pass with unchanged assertions. So do the global load contract, the catalog check, the build and the full suite.
- [x] In the browser, all 315 former top-level functions are defined, and there were no errors while opening the Whiskerfield board. The toolbar overflow menu, inspector, keyboard undo and redo, and select and Escape were exercised.
