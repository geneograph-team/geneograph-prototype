# Design

## Shell stays the single order source

`src/index.html` remains the authoritative stylesheet and classic-script order.
The build reads it once and derives both the concatenated application script
list and the rewritten shell, so there is still exactly one place that describes
startup order.

## Libraries are imported, not referenced

`build/vendor-globals.js` is the bundle entry. It imports each package, assigns
the classic global the prototype expects, and Rollup resolves the import graph
from `node_modules/`. Adding or removing a library is a change to that entry
only; the shell never names a package file.

## Why a few files are still copied

PDF.js and MapLibre are ES modules that spawn workers, and the ELK bundle runs
in a dedicated Worker or a hidden iframe. Those are separate document contexts
with their own URLs, so they cannot be inlined into the IIFE. They are copied to
`bin/vendor/<package>/` with their licenses and resolved through:

- `VENDOR_BASE` in `src/core/runtime-config.js`, rewritten by the build from
  `'../node_modules/'` to `'vendor/'`;
- the ELK wrapper references in `src/shared/elkjs/`, rewritten from
  `../../../node_modules/` to `../../vendor/`.

## Guard rails

The build rejects any `../node_modules/` tag in `src/index.html` and verifies
that the generated shell and application bundle reference no `node_modules`
path and that every local reference exists. This keeps the old pattern from
creeping back in.

## Artifact boundary

`bin/` is generated and ignored by Git; `src/` is source and is not a runnable
page. `npm run build` followed by opening `bin/index.html` from `file://` is the
supported local flow.
