## ADDED Requirements

### Requirement: One registry of recognized file formats

The application SHALL define recognized file formats once, with extensions, MIME type, Archive kind and import group, and SHALL derive import checks, file chooser `accept` lists, Archive kinds and badges and GEDCOM media classification from it. Images (JPEG, PNG, WebP) SHALL be importable wherever photos are, documents (PDF, DOCX, TXT, CSV) only in Archive and GEDCOM attachments; other recognized formats SHALL only label files.

#### Scenario: Choose files to import
- **WHEN** a user opens Archive Add files, a photo upload or the project cover upload
- **THEN** the file chooser offers exactly the registry's importable formats for that entry point, and import rejects any other format with the existing localized error

#### Scenario: Show a recognized but unsupported file
- **WHEN** an Archive file or GEDCOM link names a recognized format without an import group, such as XLSX or TIFF
- **THEN** it shows that format's kind and badge, and it is not offered for preview or import
