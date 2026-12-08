## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Sample localization follows seed provenance

Built-in sample values SHALL be localized only when the trusted sample project, record or object identity, field and seed original match and the value is unchanged. One provenance owner SHALL serve every consumer. Authored and imported content SHALL never be translated. Saving an unchanged localized value SHALL keep the canonical value; an intentional edit SHALL become authored content.

#### Scenario: Edit a localized sample field

- **WHEN** a user opens a Whiskerfield record in Russian and saves without changing a localized field
- **THEN** the stored value stays canonical
- **WHEN** the user changes that field and saves
- **THEN** the new text is stored as authored content and is no longer localized

#### Scenario: Matching text outside the sample

- **WHEN** an authored or imported record contains text equal to a sample value
- **THEN** it is shown as stored in every language
