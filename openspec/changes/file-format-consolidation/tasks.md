## 1. Format registry (P1)

- [x] 1.1 `shared/file-formats.js` with recognized formats, import groups, MIME types and the shared size limit
- [x] 1.2 Archive import, `accept` lists, photo and cover uploads, upload staging, Archive kinds and badges and GEDCOM media read the registry
- [x] 1.3 Registry, kind and badge checks; harnesses load the registry

## 2. One document renderer (P2)

- [x] 2.1 Resource Picker file preview renders through `renderArchiveDocumentContent`; Download enabled once the original loads
- [x] 2.2 DOCX sanitization check covers the picker through the shared renderer

## 9. Verification

- [ ] 9.1 Founder browser QA: Archive Add files, Albums and portrait upload, project cover, GEDCOM attachments, Archive badges (EN/RU, both themes)
- [ ] 9.2 Founder browser QA: file picker preview of PDF (paging, zoom), DOCX, TXT, CSV, an empty file and a file without a viewer; Download
