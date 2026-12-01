# Browser dependency bundling

## MODIFIED Requirements

### Requirement: Generated artifact is self-contained

The generated artifact SHALL resolve every runtime file from its own directory.
Files that cannot be inlined SHALL be copied under `vendor/<package>/` with
their license files and bundled-dependency notices, and every production
dependency SHALL appear in `THIRD-PARTY-NOTICES.txt`.

#### Scenario: Inspect the artifact

- **WHEN** the build finishes
- **THEN** neither `index.html` nor the application bundle contains a
  `node_modules` path
- **AND** every local reference in `index.html` exists in the artifact
- **AND** `LICENSE.txt`, `src/LICENSE.txt`, and `bin/LICENSE.txt` are byte-identical
- **AND** `THIRD-PARTY-NOTICES.txt` contains notices for every direct production package in `package.json`.

#### Scenario: Runtime modules

- **WHEN** a hosted Places map or an Archive PDF preview loads its ES module
- **THEN** it resolves the module and worker from the artifact's `vendor/`
  directory.

## ADDED Requirements

### Requirement: Lockfile resolution, watch-mode rebuilds, and strict shell parsing

The vendor bundle SHALL resolve third-party dependencies (including `mammoth` internals) from audited lockfile versions rather than stale precompiled copies, minify `vendor.bundle.js` with an external sourcemap, watch `src/` inputs and supplemental notices for rebuilds, and reject malformed or duplicate shell declarations cleanly.

#### Scenario: Normal Mammoth entry bundles lockfile versions

- **WHEN** Rollup builds `vendor.bundle.js` from `build/vendor-globals.js`
- **THEN** `mammoth` resolves `@xmldom/xmldom`, `jszip`, and `underscore` from `package-lock.json`
- **AND** both Archive and Resource Picker DOCX previews sanitize converted HTML with identical forbidden tags and link attributes.

#### Scenario: Watch mode and malformed shell handling

- **WHEN** source JS, CSS, `src/index.html`, or asset files change during `build:watch`
- **THEN** Rollup detects the change and updates or prunes `bin/` cleanly
- **AND** multiline tags, multiple tags on one line, duplicate application script entries, or commented/non-commented `node_modules` violations fail with an explicit file and line error.
