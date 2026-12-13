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

## 3. Save a board sticky as a note (#758)

- [x] 3.1 Save as note in the sticky context menu and inspector for board-only stickies with content
- [x] 3.2 Dialog asks for the title (first line prefilled, required) and an optional collection
- [x] 3.3 The note is created in Notes with its activity entry; the body drops a first line that matches the title and keeps formatting
- [x] 3.4 The sticky links to the note in one board Undo step; Undo leaves the note; stale stickies, titles and collections change nothing
- [x] 3.5 English, Russian and Ukrainian strings; tests for the body, the link and refused saves

## 4. Edit linked notes on the board (founder revision)

- [x] 4.1 The sticky shows only the note body; the note title is the object name; the checklist line is removed
- [x] 4.2 The sticky editor changes the note body and renaming changes the note title, each one board Undo step that skips a note changed in Notes since
- [x] 4.3 Board-only copies, export and deletion name the sticky after the note; validation rejects a name on a linked sticky
- [x] 4.4 Note link inspector section, place link row and image details styled like the Family Tree link
- [x] 4.5 Strings and tests for the body, renaming, Undo, Redo and skipped steps

## 5. Separate text with a reviewed sync (#862)

- [x] 5.1 Linked stickies store their own title and text; nothing is copied without a review, and the note glyph is removed
- [x] 5.2 Differs from Notes row and Sync with Notes in the inspector and context menu, per field in either direction, with stale-review handling
- [x] 5.3 One Undo step for both records, skipped when the note changed since; deletion, unlinking and board files keep the sticky's text
- [x] 5.4 English, Russian and Ukrainian strings; tests for local edits, differences, both directions, Undo and Redo

## 6. Verification

- [ ] 6.1 Founder QA in English and Russian, both themes, keyboard; PNG export; hosted build
