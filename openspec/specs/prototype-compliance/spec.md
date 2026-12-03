# Prototype legal notices

## Purpose

Define access to localized notices, distributed licenses and provider attribution.

## Requirements

### Requirement: Accessible prototype licensing and data-use information

The prototype SHALL provide accessible localized links to legal notices and retain applicable distributed license files and contextual credits.

#### Scenario: Review prototype legal information

- **WHEN** a user opens About or accesses distributed license notices
- **THEN** the following rules apply:

    The GeneoGraph website SHALL provide the shared user-facing privacy and licensing notices for the website and prototype. Settings → About SHALL link to the appropriate localized website privacy and license sections without duplicating the legal document in the prototype. Original distributed license files, upstream bundled-dependency notices, and first-party GPL text SHALL remain available with the prototype, and documented advisory dispositions SHALL be recorded alongside dependency pins. Notices SHALL distinguish first-party software from third-party components and assets, retain applicable original license terms and explain browser-local research and external requests. Contextual provider and map credits SHALL remain in the prototype.

#### Scenario: Open notices from the prototype

- **WHEN** a user follows the Privacy policy or Open-source licenses link in Settings → About in either supported language
- **THEN** the corresponding website Legal section opens in a new tab in that language
- **AND** the prototype remains open with its state unchanged.

#### Scenario: Open the prototype directly from local files

- **WHEN** the prototype is opened through a local file URL
- **THEN** its normal local behavior remains available, with original license files included in the distribution
- **AND** the website notice links are external and require network access.

#### Scenario: Build verifies GPL parity and notice coverage

- **WHEN** `npm run build` produces `bin/`
- **THEN** `bin/LICENSE.txt` matches repository and source-tree `LICENSE.txt` byte-for-byte
- **AND** `bin/THIRD-PARTY-NOTICES.txt` includes both bundled Rollup packages and supplemental runtime/header notices (`maplibre-gl` with bundled sub-notices, `pdfjs-dist`, `elkjs`, and `quill` header attribution).
