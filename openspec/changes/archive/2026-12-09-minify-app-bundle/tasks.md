## Implementation

- [x] Minify `app.js` with `terser` in published builds and write `app.js.map`.
- [x] Keep the readable concatenation in watch mode.
- [x] Pin `terser` as a direct dev dependency.
- [x] Document the outputs in the README and the source map.

## Verification

- [x] Sizes: `app.js` went from 10,245,099 bytes (3,410,846 gzip) to 7,604,201 bytes (3,065,542 gzip). Most of what remains is the Whiskerfield board asset (2.8 MB) and the stress data (1.0 MB), which are string data. `app.js.map` is 13.8 MB and loads only when developer tools open it.
- [x] Browser startup on local `serve`: the cold load transferred 3.41 MB before and 3.03 MB after, with DOMContentLoaded at 246 ms before and 205 ms after. Warm loads were 172 ms before and 99–167 ms after. The pane was hidden, so the timings are noisy.
- [x] The minified build gives identical layout hashes for all 16 Whiskerfield layouts. Every module opens with no console errors.
- [x] Stack positions from the minified `app.js` resolve through the map to the right `src/` file, line and name: `geneoTreeImportPreview`, `createElkTreeGraphShell` and `buildElkTreeGraph`.
- [x] `npm run build`, `npm run build:watch` and the full suite (90 checks) pass.
- [ ] Hosted Pages build: not yet run, because nothing is pushed. The workflow steps are unchanged.
