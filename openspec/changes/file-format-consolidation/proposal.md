## Why

The file support review of 11 Dec 2026 (#724 discovery) found each accepted format listed in up to nine places, a second document viewer in the resource picker that had drifted from Archive's, semicolon CSV files previewing as one column, UTF-8-only text decoding, and no limit on how far a DOCX file may expand. The founder approved phases P1 and P2 of the plan on 11 Dec 2026, with no new packages and no build change.

## What Changes

- **P1, format registry.** `src/shared/file-formats.js` lists every recognized format once: extensions, MIME type, Archive kind and import group (`image`, `document`, or none for recognized-only formats such as XLSX, TIFF and ZIP), plus the shared per-file size limit (20 MB, unchanged). Archive import and its `accept` list, photo uploads, project covers, upload staging, Archive kinds and badges, and GEDCOM media read it. Accepted formats and limits do not change.
- **P2, one document renderer.** The Resource Picker's file preview calls `renderArchiveDocumentContent` instead of its own copy of the TXT, CSV, DOCX and PDF dispatch, so it gains the empty-document and failure states of the Archive viewer. Its two picker-only error strings are removed.
- **P2, text and CSV.** One text decoder for TXT and CSV previews and CSV import checks: UTF-16 by byte order mark, valid UTF-8, then Windows-1251 or Windows-1252 by byte pattern. CSV detects comma, semicolon or tab instead of assuming a comma, so Russian and European spreadsheet exports show their columns. Long TXT files render in 200,000-character steps as the reader scrolls.

## Not in this change

No new formats (#724 XLSX/XLS stays separate), no package or build changes, no change to the 20 MB limit (aligning with #332's 25 MiB is a separate decision).

## Impact

`src/shared/file-formats.js` (new, loaded before the first shared script), Archive documents and navigation, person photo upload constants, project covers, upload staging, GEDCOM media, the Resource Picker file preview, `shared` catalogs, test harnesses that load these scripts, `doc/source-map.md`.
