# Browser dependency bundling

## Purpose

Defines how third-party browser libraries reach the prototype and how the
generated artifact stays self-contained and openable from local files.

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
their license files.

#### Scenario: Inspect the artifact

- **WHEN** the build finishes
- **THEN** neither `index.html` nor the application bundle contains a
  `node_modules` path
- **AND** every local reference in `index.html` exists in the artifact

#### Scenario: Runtime modules

- **WHEN** a hosted Places map or an Archive PDF preview loads its ES module
- **THEN** it resolves the module and worker from the artifact's `vendor/`
  directory

### Requirement: Direct local opening

The generated artifact SHALL remain openable from a `file://` URL without a
server or `node_modules/`.

#### Scenario: Open the built page

- **WHEN** a user opens the built `index.html` from local files
- **THEN** the application starts, renders its modules and reports no unhandled
  script errors
- **AND** local Places lists and manual coordinates remain available
