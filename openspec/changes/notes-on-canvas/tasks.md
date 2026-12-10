## 1. Linked note stickies and Add to canvas from Notes (#756)

- [x] 1.1 `noteRef` on sticky nodes in validation, normalization and the data contract
- [x] 1.2 One display helper for the note content, used by the scene, Pixi rich text, inspector, layer title and PNG export
- [x] 1.3 Read-only linked stickies; Open in Notes and Make board-only in the context menu and inspector
- [x] 1.4 Add to canvas in the note menu and the Notes bulk toolbar through the shared transfer
- [x] 1.5 Note deletion keeps board-only copies; delete confirmations count the boards
- [x] 1.6 `.ggboard` export embeds note content; import rejects `noteRef`
- [x] 1.7 English, Russian and Ukrainian strings
- [x] 1.8 Tests: validation, display content, descriptor and repeat adds, deletion conversion, export and import

## 2. Existing note from the board toolbar (#757)

- [x] 2.1 Existing note… in the Notes & text menu, the mobile toolbar and the toolbar overflow menu
- [x] 2.2 Shared note picker with notes already on the board checked; only newly checked notes are added
- [x] 2.3 Grid around the viewport centre, one Undo step, new stickies selected; stale board or note changes nothing
- [x] 2.4 English, Russian and Ukrainian strings; tests for repeats, archived notes, Undo and stale saves

## 3. Verification

- [ ] 3.1 Founder QA in English and Russian, both themes, keyboard; PNG export; hosted build
