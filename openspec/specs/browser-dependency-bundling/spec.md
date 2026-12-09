# Browser dependency bundling

## Purpose

Defines how third-party browser libraries reach the prototype and how the
generated artifact stays self-contained and runnable over local or hosted HTTP(S).

## Requirements

### Requirement: Libraries enter through the bundle entry

The application shell SHALL NOT reference a package file in `node_modules/`.
Third-party browser libraries SHALL be imported by `build/vendor-globals.js` and
bundled into the generated artifact.

#### Scenario: Shell has no package paths

- **WHEN** the build reads `src/index.html`
- **THEN** no stylesheet or script tag points at `node_modules/`
- **AND** the shell names only the generated bundles and application scripts

#### Scenario: Reintroduced package tag

- **WHEN** `src/index.html` contains a `../node_modules/` reference
- **THEN** the build fails with an error naming the offending reference

### Requirement: Generated artifact is self-contained

The generated artifact SHALL resolve every runtime file from its own directory.
Files that cannot be inlined SHALL be copied under `vendor/<package>/` with
their license files and applicable supplemental bundled notices; every direct
production package SHALL be represented in the generated third-party notices.

#### Scenario: Inspect the artifact

- **WHEN** the build finishes
- **THEN** neither `index.html` nor the application bundle contains a
  `node_modules` path
- **AND** every local reference in `index.html` exists in the artifact

#### Scenario: Runtime modules

- **WHEN** a hosted Places map or an Archive PDF preview loads its ES module
- **THEN** it resolves the module and worker from the artifact's `vendor/`
  directory

### Requirement: Supported local and hosted execution

The generated artifact SHALL run over HTTP(S) without `node_modules/` at
runtime. Direct `file://` opening and serving `src/` are unsupported.

#### Scenario: Open the built page

- **WHEN** a user opens the built application from a local static HTTP server
  or the hosted HTTPS deployment
- **THEN** the application starts, renders its modules and reports no unhandled
  script errors
- **AND** local Places lists and manual coordinates remain available when map
  services are unavailable

### Requirement: Locked browser dependency resolution and vendor output

Mammoth SHALL resolve through its normal package entry using browser-compatible
resolution, including its transitive dependencies from the lockfile rather than
a separately precompiled Mammoth distribution. The vendor bundle SHALL be
minified while retaining its GPL banner and external source map. The
dependency review policy in [README](../../../README.md#dependency-review-policy)
owns advisory disposition and targeted verification.

#### Scenario: Build Mammoth from locked dependencies

- **WHEN** Rollup builds the vendor bundle
- **THEN** Mammoth resolves its XML, ZIP and utility dependencies through the
  installed lockfile graph and remains available through the classic global API

### Requirement: Application bundle and debugging

One-shot builds SHALL minify the classic application bundle without changing
its shared global names or script order and emit an external source map.
Watch mode SHALL retain the readable concatenation without the application map.

#### Scenario: Build or watch the application

- **WHEN** the prototype is built with `npm run build`
- **THEN** `bin/app.js` is minified and `bin/app.js.map` maps back to source
- **WHEN** `npm run build:watch` runs
- **THEN** the application bundle remains readable and stale maps are pruned

### Requirement: Watch mode and shell guards

Watch mode SHALL track source files/directories, localization catalogs and supplemental notices, update
the generated artifact when relevant inputs change and prune stale generated
outputs. One-shot builds SHALL clean and rebuild the artifact. The shell's
script order remains authoritative. Shell parsing SHALL reject unsupported
multiline or multiple script/link opening tags per line, duplicate application
script or vendor-bundle entries, and missing required bundle declarations.

#### Scenario: Change watched application inputs

- **WHEN** source JS, CSS, localization catalogs, the shell or assets change during watch mode
- **THEN** the generated artifact is rebuilt and deleted assets are pruned

#### Scenario: Invalid shell declarations

- **WHEN** the shell contains duplicate bundled script references or unsupported
  multiline or multiple opening tags
- **THEN** the build fails with a diagnostic rather than silently accepting
  the unsupported shell convention
