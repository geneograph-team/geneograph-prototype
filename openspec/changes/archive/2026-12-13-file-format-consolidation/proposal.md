## Why

The file support review of 11 Dec 2026 (#724 discovery) found each accepted format listed in up to nine places, a second document viewer in the resource picker that had drifted from Archive's, semicolon CSV files previewing as one column, UTF-8-only text decoding, and no limit on how far a DOCX file may expand. The founder approved phases P1 and P2 of the plan on 11 Dec 2026, with no new packages and no build change.

## What Changes

- **P1, format registry.** `src/shared/file-formats.js` lists every recognized format once: extensions, MIME type, Archive kind and import group (`image`, `document`, or none for recognized-only formats such as XLSX, TIFF and ZIP), plus the shared per-file size limit (20 MB, unchanged). Archive import and its `accept` list, photo uploads, project covers, upload staging, Archive kinds and badges, and GEDCOM media read it. Accepted formats and limits do not change.
- **P2, one document renderer.** The Resource Picker's file preview calls `renderArchiveDocumentContent` instead of its own copy of the TXT, CSV, DOCX and PDF dispatch, so it gains the empty-document and failure states of the Archive viewer. Its two picker-only error strings are removed.
- **P2, text and CSV.** One text decoder for TXT and CSV previews and CSV import checks: UTF-16 by byte order mark, valid UTF-8, then Windows-1251 or Windows-1252 by byte pattern. CSV detects comma, semicolon or tab instead of assuming a comma, so Russian and European spreadsheet exports show their columns. Long TXT files render in 200,000-character steps as the reader scrolls.
- **P2, ZIP guard.** `src/shared/zip-guard.js` inflates every entry of a DOCX before Mammoth converts it at import, counting real output and stopping at 100 MB or 5,000 entries; encrypted, ZIP64 and unusual compression are refused. It uses the browser's `DecompressionStream`, so no package is added. XLSX (#724) and .ggproj backups (#332) can reuse it.
- **P3, package hygiene** (founder approved, 11 Dec 2026, including the protected build change). Mammoth 1.13.1, DOMPurify 3.5.1 and Papa Parse 5.7.1. The vendor bundle becomes an ES module loaded as a module script, so dynamic imports become chunks: Mammoth (about 280 KB) loads with the first DOCX through `loadMammoth()` instead of at startup, and PixiJS's own renderer extensions load when a board opens. Notices are unchanged.
- **P4, XLSX previews** (founder approved read-excel-file 9.3.26, 11 Dec 2026). XLSX joins the `document` import group. Import checks the file with the ZIP guard and reads it once; the Archive viewer and the Resource Picker show each sheet as a table with a sheet switcher, dates in the reader's language, TRUE/FALSE, saved formula results and the first 200 columns. read-excel-file's single-threaded build loads with the first workbook through `loadXlsxReader()`. Legacy XLS stays recognized-only.

## Not in this change

Already imported files and sample assets are not re-checked when viewed. No formats beyond XLSX (legacy XLS is deferred, so no SheetJS licence exception), no packages beyond read-excel-file and its fflate dependency, no deployment workflow change, no change to the 20 MB limit (aligning with #332's 25 MiB is a separate decision).

## Impact

`src/shared/file-formats.js` (new, loaded before the first shared script), Archive documents and navigation, person photo upload constants, project covers, upload staging, GEDCOM media, the Resource Picker file preview, `shared` catalogs, `package.json` and lockfile, `rollup.config.js`, `build/vendor-globals.js`, the shell's vendor script tag, README, design document, test harnesses that load these scripts, `doc/source-map.md`.
