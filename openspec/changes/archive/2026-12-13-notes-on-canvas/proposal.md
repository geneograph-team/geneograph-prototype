## Why

Issue #25 brings project notes onto Geneograph boards. It is split into #756 (Add notes to canvas from Notes, owns the linked sticky), #757 (Add an existing note from the board) and #758 (Save a board sticky as a note).

## What Changes

- Sticky nodes accept an optional `noteRef: { scope: 'project', id }` to a note in the same project. A linked sticky keeps its own text, formatting and title (its object name), which start equal to the note's body and title (#862). The checklist stays in Notes.
- An edit on the canvas or in Notes never changes the other side. A sticky that differs shows a "Differs from Notes" row in the inspector. Sync with Notes (inspector row and context menu) lists the title and the content when they differ, with both values and their formatting. The user picks a direction for each and applies them together; Cancel changes nothing, and a review that is out of date is refreshed instead of applied. One Undo step restores both records and is skipped, with a message, if the note changed in Notes since. Open in Notes opens the note; Make canvas-only drops the link and keeps the sticky's text, in one Undo step.
- The inspector shows a Note link section styled like the Family Tree link: the linked note with Open in Notes and Make board-only, or Save as note for a board-only sticky. Place nodes use the same link row with Change place, Open in Places and Make board-only, and image details use it with a thumbnail, Replace image and Open in Albums or Archive.
- Notes: Add to canvas in the note "..." menu (list rows and editor) and the bulk toolbar, through the shared board chooser and transfer from #595. Repeat adds skip notes already on the board and select them.
- Board toolbar: Existing note… in the Notes & text menu (and the mobile toolbar) opens the shared note picker with notes already on the board checked. Newly checked notes become linked stickies in a grid around the viewport centre, in one Undo step, and are selected.
- Save as note in the sticky context menu and inspector, for board-only stickies with content: a dialog offers a title (suggested from the sticky's name or first line, and may be empty) and an optional collection, creates the note in Notes with all of the sticky's content and links the sticky, with the same title and content, in one board Undo step. Undo leaves the note in Notes.
- Deleting notes first turns their linked stickies into board-only stickies with their own text; the delete confirmations say how many boards keep a copy.
- `.ggboard` export writes linked stickies as board-only stickies; import never links to a note.
- Formatted sticky and text content now draws through the rich-text snapshot on the board; the scene had checked for a format name that is never stored.

## Decisions

Founder decisions on #25 (10 Dec 2026): live linked sticky; all three ways to link; a deleted note leaves board-only copies and the delete dialog counts the boards; revised the same day: the sticky shows only the note body and is edited on the board, the note title is the object name, the checklist stays in Notes, board edits are board Undo steps that skip a note changed in Notes since, and link actions follow the Family Tree link style; superseded on 12 Dec 2026 by #862: the sticky and the note keep separate text with a reviewed sync in either direction, and (13 Dec 2026) linked stickies have no note glyph; no "On boards" list in Notes; Save as note asks for a title first with an optional collection. Defaults: repeat adds skip and select, archived notes stay visible, Make board-only mirrors places, Undo of Save as note leaves the note in Notes.

## Impact

Geneograph board records, validation, scene and Pixi rich text, inspector, context menu, transfer and board files; Notes menus, bulk toolbar and deletion. The data contract documents `noteRef`.
