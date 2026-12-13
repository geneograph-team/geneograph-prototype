## Why

Issue #738 replaces the Notes-only preview idea with one shared, read-only record preview, based on the People Profile connected-record preview. The founder also asked (10 Dec 2026, with #751, #752, #754 and #755) that previews fit without scrolling where that makes sense, such as images, and that the preview carry its own controls to open the record in its module, edit it and unlink it. #754 (width, scrolling and type in the Profile preview) is folded in so it is built once.

## What Changes

- `src/shared/record-preview.js` and `record-preview.css` own the preview content for photos, Archive files, notes and sources, its async mounting (the Archive document renderer and read-only Quill), and the full viewer with cyclic Previous/Next, Left/Right keys and the PDF key exceptions from #657 and #720. Strings live in `shared:recordPreview`.
- Caller contract: `openRecordPreviewViewer({ kind, items, index, projectId, actions, onClose })`. Callers own their record queries, order, selection, actions and restoration. The viewer reads each record again by project before showing it; a deleted or foreign record shows an unavailable message.
- Actions are `{ id, label, icon, run }` from the caller, shown in the viewer header and, in Profile, in the inline preview head too. An action closes the viewer and runs on the next frame.
- Images fit the full viewer without scrolling, with details beside them (below on narrow screens). Notes and documents scroll in the modal body only; a document body is no longer its own scroll container, which had stopped the wheel (#754). The 80ch note cap is gone.
- Profile: inline notes and readable documents are clipped to a 360px excerpt with Open full view below. Actions: Open in Albums/Archive/Notes, Edit (not for notes) and Unlink. Places keep their Profile map preview. The preview title is 18px.
- Other modules (founder, 10 Dec 2026, after QA): a click on a linked photo, file, note or source in the shared connected lists (People and Family Tree person panel, Places inspector, Archive inspectors, Albums photo detail) opens the shared viewer over that list instead of leaving for another module. The viewer offers Open in the record's module, which navigates as the click did before, and Unlink when the list has an unlink control, which runs that control so the list keeps its own confirmation. People, places and events still navigate.
- Notes: linked photos, files, sources and related notes open the shared viewer in place, in sidebar order. The viewer offers Open in the record's module (Open note for related notes) and Unlink with the section's existing confirmation. The shared file and source list binders take an optional `onOpen`.

## Decisions

Founder, 10 Dec 2026: coordinate #754 with #738; no scrolling where appropriate, such as images; "go to the full file" opens the record in its own module; build in the recommended order. Defaults chosen here: notes get no separate Edit action because Open already edits; in Notes a click on a linked photo, file, source or related note previews it in place, and the preview's Open button navigates as the click did before.

## Not in this change

The specialist viewers stay: the Albums photo workspace, the Archive document and image views, the Places map and resource-picker previews. Clicks on people, places and events keep navigating.

## Impact

People Profile explorer and viewer, Notes editor sidebar, shared Archive file and source list binders, Archive document image markup class, catalogs (`shared`, `people`, `notes`).
