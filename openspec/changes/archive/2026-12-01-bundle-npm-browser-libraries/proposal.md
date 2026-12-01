# Proposal

## Why

The prototype still shipped browser libraries as loose files: `src/index.html`
named `../node_modules/<package>/...` for D3, PixiJS, Quill, DOMPurify,
PapaParse, mammoth and html-to-image, and the old `src/vendor/` copies had to be
kept in sync by hand. The shell therefore depended on the repository layout and
on `node_modules/` being present next to `src/`, which is neither a source
concern nor a valid deployment artifact.

## What Changes

- Import every browser library from its pinned npm package in
  `build/vendor-globals.js`, and let Rollup bundle them into one
  `bin/vendor.bundle.js` IIFE that publishes the classic globals the prototype
  expects. The shell no longer names a single library file.
- Generate `bin/vendor.css` from the MapLibre GL JS and Quill stylesheets so the
  shell links one bundled stylesheet instead of package paths.
- Keep only the assets that cannot be inlined — PDF.js and MapLibre ES modules
  with their workers, and the ELK bundle used by a separate worker/iframe
  document — as copied files under `bin/vendor/<package>/`, resolved through
  the single `VENDOR_BASE` declaration and the ELK wrapper references.
- Reject a `../node_modules/` tag in `src/index.html` at build time, and fail
  the build if `bin/index.html` or `bin/app.js` still references
  `node_modules`.
- Make `bin/` the only runnable artifact: `src/` stays the authoritative source
  tree and is no longer opened directly.

## Capabilities

### New Capabilities

- `browser-dependency-bundling`: How third-party browser libraries enter the
  prototype, how the generated artifact stays self-contained, and how direct
  `file://` opening is preserved.

### Modified Capabilities

None.

## Impact

`src/index.html`, `rollup.config.js`, `build/vendor-globals.js`,
`src/core/runtime-config.js`, the ELK wrappers, the Pages workflow, the local
setup instructions, and the docs that described `src/` as runnable. No
application behavior, canonical record or board format changes.
