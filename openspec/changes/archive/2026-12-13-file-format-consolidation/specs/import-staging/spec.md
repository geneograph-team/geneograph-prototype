## ADDED Requirements

### Requirement: One registry of recognized file formats

The application SHALL define recognized file formats once, with extensions, MIME type, Archive kind and import group, and SHALL derive import checks, file chooser `accept` lists, Archive kinds and badges and GEDCOM media classification from it. Images (JPEG, PNG, WebP) SHALL be importable wherever photos are, documents (PDF, DOCX, TXT, CSV, XLSX) only in Archive and GEDCOM attachments; other recognized formats SHALL only label files.

#### Scenario: Choose files to import
- **WHEN** a user opens Archive Add files, a photo upload or the project cover upload
- **THEN** the file chooser offers exactly the registry's importable formats for that entry point, and import rejects any other format with the existing localized error

#### Scenario: Show a recognized but unsupported file
- **WHEN** an Archive file or GEDCOM link names a recognized format without an import group, such as XLS or TIFF
- **THEN** it shows that format's kind and badge, and it is not offered for preview or import

### Requirement: Bounded ZIP containers on import

Before a DOCX or XLSX file is read at import, the application SHALL inflate every entry and stop at 100 MB of total output or 5,000 entries, without trusting declared sizes. It SHALL refuse encrypted entries, ZIP64 and compression other than stored or deflate, and SHALL report damaged containers. Refusals SHALL use localized import errors and leave no record.

#### Scenario: Import a DOCX that expands too far
- **WHEN** a user adds a DOCX whose entries inflate beyond 100 MB, whatever sizes it declares
- **THEN** the import stops reading it, lists it in the rejection log with the size limit, and adds nothing

#### Scenario: Import an encrypted or damaged DOCX or XLSX
- **WHEN** a user adds a DOCX or XLSX that is encrypted, truncated or has corrupt compressed data
- **THEN** it is rejected with a localized message

#### Scenario: Import a damaged workbook
- **WHEN** a user adds an XLSX that passes the guard but cannot be read as a workbook
- **THEN** it is rejected with the localized damaged-document message and adds nothing and other selected files continue
