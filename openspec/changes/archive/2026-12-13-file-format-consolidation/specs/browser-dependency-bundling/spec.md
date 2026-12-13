## MODIFIED Requirements

### Requirement: Locked browser dependency resolution and vendor output

Mammoth SHALL resolve through its normal package entry with its lockfile dependencies, not a precompiled distribution. The vendor bundle SHALL be a minified ES module loaded as a module script, with its GPL banner and external source maps. Libraries only some workflows need SHALL be dynamic imports emitted as `vendor/chunks/` and loaded on first use. The [dependency review](../../../../../../doc/dependency-review.md) policy owns advisory disposition.

#### Scenario: Build Mammoth from locked dependencies
- **WHEN** Rollup builds the vendor bundle
- **THEN** Mammoth resolves its XML, ZIP and utility dependencies through the installed lockfile graph into one on-demand chunk, and the startup bundle exposes only the `loadMammoth()` global

#### Scenario: Open or import the first DOCX
- **WHEN** a session opens or imports its first DOCX
- **THEN** the Mammoth chunk loads once and later DOCX files reuse it; if it cannot load, the document shows the localized viewer-unavailable failure

#### Scenario: Open or import the first XLSX
- **WHEN** a session opens or imports its first XLSX
- **THEN** read-excel-file's single-threaded build loads once as its own chunk through `loadXlsxReader()`, with no worker, and the startup bundle does not contain it

#### Scenario: Watch mode keeps chunks
- **WHEN** `npm run build:watch` rebuilds
- **THEN** the current chunks and their maps are kept and only stale outputs are pruned
