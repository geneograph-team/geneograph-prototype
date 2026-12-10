## Why

Issue #25 brings project notes onto Geneograph boards. It is split into #756 (Add notes to canvas from Notes, owns the linked sticky), #757 (Add an existing note from the board) and #758 (Save a board sticky as a note).

## What Changes

- Sticky nodes accept an optional `noteRef: { scope: 'project', id }` to a note in the same project. A linked sticky stores no text: it shows the note's title in bold, its formatted body and "N of M done" when the note has a checklist, clipped to the sticky, with a small note glyph. Board-local styling and size stay editable.
- A linked sticky is read-only on the board. Double-click, Enter and Open in Notes (context menu and inspector) open the note; Make board-only copies the current content into the sticky and drops the link in one Undo step.
- Notes: Add to canvas in the note "..." menu (list rows and editor) and the bulk toolbar, through the shared board chooser and transfer from #595. Repeat adds skip notes already on the board and select them.
- Board toolbar: Existing note… in the Notes & text menu (and the mobile toolbar) opens the shared note picker with notes already on the board checked. Newly checked notes become linked stickies in a grid around the viewport centre, in one Undo step, and are selected.
- Save as note in the sticky context menu and inspector, for board-only stickies with content: a dialog asks for the title (first line prefilled) and an optional collection, creates the note in Notes with the rest of the content and links the sticky in one board Undo step. Undo leaves the note in Notes.
- Deleting notes first turns their linked stickies into board-only stickies with the last content; the delete confirmations say how many boards keep a copy.
- `.ggboard` export writes linked stickies as board-only stickies; import never links to a note.
- Formatted sticky and text content now draws through the rich-text snapshot on the board; the scene had checked for a format name that is never stored.

## Decisions

Founder decisions on #25 (10 Dec 2026): live linked sticky, edited in Notes only; all three ways to link; a deleted note leaves board-only copies and the delete dialog counts the boards; the sticky shows title, formatted body and checklist count; no "On boards" list in Notes; Save as note asks for a title first with an optional collection. Defaults: repeat adds skip and select, archived notes stay visible, Make board-only mirrors places, Undo of Save as note leaves the note in Notes.

## Impact

Geneograph board records, validation, scene and Pixi rich text, inspector, context menu, transfer and board files; Notes menus, bulk toolbar and deletion. The data contract documents `noteRef`.
