## 1. Shared owner (#738)

- [x] 1.1 Move Profile preview content, mounting and the full viewer into `shared/record-preview.js` and `record-preview.css`; Profile keeps its explorer and Places preview
- [x] 1.2 Caller contract with project-scoped re-reads; deleted and foreign records show an unavailable message
- [x] 1.3 Strings in `shared:recordPreview`; People keys only the moved code used are removed

## 2. Presentation and actions (#738, #754)

- [x] 2.1 Caller actions in the viewer header and the Profile inline head: Open in module, Edit (not notes), Unlink
- [x] 2.2 Images fit the viewer beside their details; documents and notes scroll in the modal body only
- [x] 2.3 Wheel scrolling over documents in the viewer; no note width cap; 18px preview title
- [x] 2.4 Inline excerpts for notes and readable documents with Open full view
- [x] 2.5 Photo and file details share one labelled list; files drop the type label (founder QA)

## 3. Notes consumer (#738)

- [x] 3.1 Linked photos, files, sources and related notes preview in place, in sidebar order
- [x] 3.2 Open in module and Unlink through the existing confirmations; editor, draft and scroll untouched
- [x] 3.3 English and Russian strings

## 4. Other modules (founder QA follow-up)

- [x] 4.1 Profile note and document excerpts fill the height beside the record list and fade only when cut off
- [x] 4.2 Shared file, source and note list binders preview in place, with Open in module and the row's own Unlink
- [x] 4.3 Linked photos in the People and Family Tree person panel and the Places inspector, and linked photos, files, notes and sources in the Archive inspectors, preview in place

## 5. Verification

- [x] 5.1 Resolver and action markup check (`tests/shared/test-record-preview.cjs`), catalog check, build and maintained suite
- [x] 5.2 Agent browser spot checks: Profile inline and viewer for photo, image, DOCX, CSV, PDF, note, source and place; wheel over DOCX and PDF; narrow photo viewer; Notes previews and unlink cancel; person panel, Places, Archive and Albums lists
- [x] 5.3 Founder QA in English and Russian, both themes, keyboard, narrow and wide (founder QA passed)
