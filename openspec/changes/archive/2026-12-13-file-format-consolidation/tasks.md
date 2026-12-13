## 1. Format registry (P1)

- [x] 1.1 `shared/file-formats.js` with recognized formats, import groups, MIME types and the shared size limit
- [x] 1.2 Archive import, `accept` lists, photo and cover uploads, upload staging, Archive kinds and badges and GEDCOM media read the registry
- [x] 1.3 Registry, kind and badge checks; harnesses load the registry

## 2. One document renderer (P2)

- [x] 2.1 Resource Picker file preview renders through `renderArchiveDocumentContent`; Download enabled once the original loads
- [x] 2.2 DOCX sanitization check covers the picker through the shared renderer

## 3. Text and CSV (P2)

- [x] 3.1 Shared text decoder (UTF-16 BOM, UTF-8, Windows-1251/1252) for previews and CSV import checks
- [x] 3.2 CSV delimiter detection (comma, semicolon, tab); one-column files stay valid
- [x] 3.3 Stepped rendering for long TXT files
- [x] 3.4 Encoding, delimiter and stepped text checks

## 4. ZIP guard (P2)

- [x] 4.1 `shared/zip-guard.js`: measured inflation, entry and size limits, encryption, ZIP64 and method refusal, damage detection
- [x] 4.2 DOCX import check runs the guard before Mammoth; EN/RU messages
- [x] 4.3 Container checks with synthetic bombs, lying sizes, encrypted, truncated and corrupt files and the sample DOCX

## 5. Package hygiene (P3)

- [x] 5.1 Mammoth 1.13.1, DOMPurify 3.5.1, Papa Parse 5.7.1; lockfile changes limited to these entries
- [x] 5.2 ES module vendor bundle with `vendor/chunks/`; Mammoth through `loadMammoth()`; watch mode keeps chunks
- [x] 5.3 DOCX check: DOMPurify version, Mammoth absent from startup bundle, one Mammoth chunk; notices unchanged
- [x] 5.4 Agent browser spot check: app starts with no errors and no chunk requests; first DOCX loads the Mammoth chunk; a board renders after loading the PixiJS chunks

## 6. XLSX previews (P4)

- [x] 6.1 read-excel-file 9.3.26 through `loadXlsxReader()` as an on-demand chunk (single-threaded build); lockfile changes limited to its entries
- [x] 6.2 XLSX in the registry's `document` group; import runs the ZIP guard and reads the workbook; EN/RU drop text
- [x] 6.3 Workbook viewer: sheet switcher, empty sheet and workbook states, 200-column limit note, localized dates, booleans and saved formula values
- [x] 6.4 Workbook checks with generated XLSX fixtures; agent browser spot check of import, preview, sheet switching and a damaged file

## 9. Verification

- [ ] 9.1 Founder browser QA: Archive Add files, Albums and portrait upload, project cover, GEDCOM attachments, Archive badges (EN/RU, both themes) (no result recorded; founder approved archiving on 13 Dec 2026)
- [ ] 9.2 Founder browser QA: file picker preview of PDF (paging, zoom), DOCX, TXT, CSV, an empty file and a file without a viewer; Download (no result recorded; founder approved archiving on 13 Dec 2026)
- [ ] 9.3 Founder browser QA: import and preview a semicolon CSV and a Windows-1251 TXT in Archive and Profile (no result recorded; founder approved archiving on 13 Dec 2026)
- [ ] 9.4 Founder browser QA: add the sample DOCX and an ordinary Word file in Archive and as a GEDCOM attachment; add a renamed ZIP or a password-protected DOCX and see the localized rejection (no result recorded; founder approved archiving on 13 Dec 2026)
- [ ] 9.5 Founder browser QA on the hosted build after the next deployment: boards, maps, PDF and DOCX previews (no result recorded; founder approved archiving on 13 Dec 2026)
- [ ] 9.6 Founder browser QA: add a real multi-sheet XLSX with dates and formulas in Archive and as a GEDCOM attachment, switch sheets, preview it in the file picker; a renamed .xls is rejected (no result recorded; founder approved archiving on 13 Dec 2026)
