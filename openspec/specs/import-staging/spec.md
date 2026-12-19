# Import staging

## Purpose

Define local batch progress, validation, temporary preview budgets and original asset ownership.

## Requirements

### Requirement: Responsive staged import feedback

Local batch imports SHALL provide accessible progress, protect in-flight work and distinguish failures from committed successes.

#### Scenario: Prepare and commit a local batch

- **WHEN** the user stages, confirms or retries an Albums or Archive import
- **THEN** the following rules apply:

    Albums and Archive local batch imports SHALL expose localized progress before preparation and confirmed commit, with meaningful processed/total and failure counts, indeterminate finalization, and accessible progress feedback. Busy work SHALL prevent duplicate submission and ordinary dismissal, yield cooperatively, preserve original assets and destination/linking/validation semantics, and restore idle controls or close on success. Failures SHALL be reported distinctly; successful imports SHALL NOT be committed again on retry.

#### Scenario: Confirm a staged batch

- **WHEN** the user submits a valid staged import
- **THEN** localized progress precedes preparation and commit, controls prevent duplicate submission and outcomes distinguish success and failure

### Requirement: Albums upload destination

Add photos in Albums SHALL add every uploaded photo to the project's photos. When an album is open, the upload SHALL also add each photo to that album. The destination SHALL be fixed when the dialog opens, and the dialog SHALL say whether photos go to the current album or the project.

#### Scenario: Add photos while an album is open
- **WHEN** a user opens an album, chooses Add photos and confirms the staged photos
- **THEN** each new photo is in the project's photos and in that album, and the album's photos and count include it

#### Scenario: Add photos with no album open
- **WHEN** a user confirms Add photos from All photos, Favourites, Not in an album or the albums overview
- **THEN** the new photos are in the project's photos and in no album

### Requirement: Bounded staging previews

Image staging SHALL use bounded, shared preview and validation resources without changing original bytes or committed assets.

#### Scenario: Validate and preview staged files

- **WHEN** a batch is inspected, previewed, changed or committed
- **THEN** the following rules apply:

    Staged images SHALL use lightweight shells and supported display-sized derivatives prepared near the viewport. Mounted previews, derivative bytes and concurrent jobs SHALL be bounded; unavailable previews SHALL retain generic fallbacks. Removal, replacement and closing SHALL release owned temporary URLs and prevent stale completion. Committed asset URLs SHALL NOT be revoked by staging. Existing canonical storage and full-resolution viewing SHALL remain intact. Staging SHALL use the shared derivative generation slot. Repeated validation of an unchanged File SHALL reuse equivalent inspection results. Albums, Archive and compatible photo pickers SHALL share format, size, signature, format-boundary, browser load and dimension checks. Ordinary validation SHALL avoid mandatory bitmap creation. Non-image document validation and original storage SHALL retain their existing contracts. Main Albums and Archive imports SHALL batch scoped notifications, including the final partial batch before linking or rendering.

    The staging session SHALL allow at most 32 mounted derivative images and 2 MiB encoded derivatives, with a maximum 192-pixel preview edge and a 48 Mi-pixel source dimension guard; these are application resource budgets, not total browser memory guarantees. Main import notification batches contain at most 16 successful additions before a flush. Image validation SHALL check JPEG/PNG terminal markers within the final 64 KiB and WebP declared RIFF length against the file; it SHALL release owned temporary validation URLs on success or failure. These checks plus browser loading detect the tested truncations but do not guarantee detection of every corrupt image. Unusual JPEG/PNG trailers outside the terminal scan window may be rejected. The original image bytes and caller-specific format/size/storage policies remain unchanged.

#### Scenario: Remove a staged image

- **WHEN** a preview target is removed or the staging session closes during generation
- **THEN** temporary leases and URLs are released, obsolete results cannot mount, and committed originals remain untouched

### Requirement: Persistent upload rejection list

Upload dialogs SHALL show rejected files in one shared error box between the dropzone and the staged files. Each row SHALL show the file name and a localized reason. Rejections SHALL persist across further selections and removal of staged files during the dialog session, SHALL be listed once per file and reason, and SHALL leave when dismissed, when the same file is later prepared successfully, or when the dialog closes. Commit-time failures SHALL replace only earlier commit-time failures.

#### Scenario: Choose more files after a rejection

- **WHEN** a user chooses an unsupported file and a valid photo, then chooses another valid photo
- **THEN** the rejection for the unsupported file is still listed with its name and reason
- **AND** both valid photos are staged

#### Scenario: Retry a rejected file

- **WHEN** the same rejected file is chosen again and is rejected again
- **THEN** it is listed once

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
