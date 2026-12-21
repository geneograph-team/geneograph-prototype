# Sample seed ownership

## Purpose

Define data-only sample startup, stable evidence references and localization of unchanged sample values.

## Requirements

### Requirement: Seed data and runtime stay separate
Sample genealogy, board collections, Archive, Notes, source links,
and other sample-only initialization SHALL live in `src/seed/`
or referenced data-only seed assets. Runtime canvas/paint factories,
Archive Source helpers, and Notes model behavior SHALL remain in
their owning modules.

#### Scenario: Classic script startup
- **WHEN** the built `bin/` application opens over HTTP(S)
- **THEN** ordered classic scripts initialize sample records before
  consumers without duplicate setup
- **AND** the genealogy seed derives timeline events once without changing authored
  Source, Archive or Notes links
- **AND** later startup validates the authored collections and evidence links

### Requirement: Stable prototype graph
Sample IDs, linked evidence, board assets, and references SHALL be
project-consistent and available to their connected views.

#### Scenario: Open the sample research workspace
- **WHEN** the canonical sample loads
- **THEN** linked genealogy, Archive, Notes and Geneograph board views
  resolve their related records

### Requirement: One built-in sample project

The app SHALL start with one Whiskerfield sample project (`whiskerfield`). It
SHALL be listed first, selected at startup and used by the product tour. Every
record ID in it SHALL start with `wf-`.

#### Scenario: Open the sample project

- **WHEN** a person opens the sample project
- **THEN** only its people, places, photos, files, notes and canvases are shown
- **AND** unchanged sample text follows the interface language

#### Scenario: Review the sample

- **WHEN** Review Center scans the unedited sample
- **THEN** it reports five prepared cases: a death before birth, a marriage outside a lifespan, an occupation outside a lifespan, a possible duplicate person and a parent older than 50

### Requirement: Sample localization follows seed provenance

Built-in sample values SHALL be localized only when the trusted sample project, record or object identity, field and seed original match and the value is unchanged. One provenance owner SHALL serve every consumer. Authored and imported content SHALL never be translated. Saving an unchanged localized value SHALL keep the canonical value; an intentional edit SHALL become authored content.

#### Scenario: Edit a localized sample field

- **WHEN** a user opens a Whiskerfield record in Russian and saves without changing a localized field
- **THEN** the stored value stays canonical
- **WHEN** the user changes that field and saves
- **THEN** the new text is stored as authored content and is no longer localized

#### Scenario: Edit one name segment

- **WHEN** one name segment of a sample person is changed, by editing or by Geneograph sync
- **THEN** the other unchanged segments stay localized everywhere the name is shown, including Family Tree cards, the toolbar person picker and the person panel
- **AND** the Geneograph sync review shows each unchanged sample segment localized on both sides, while comparison and transfer use the stored values and viewing never stores a translation

#### Scenario: Matching text outside the sample

- **WHEN** an authored or imported record contains text equal to a sample value
- **THEN** it is shown as stored in every language
