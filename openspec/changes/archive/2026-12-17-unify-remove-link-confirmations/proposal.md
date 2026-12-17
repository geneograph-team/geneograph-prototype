## Why

Founder QA (#631 / 21.1, 16 Dec 2026) found that Remove link confirmations look different in each module (#976). Notes and Archive files show a title, the record's name, and a box with a bold line saying what is kept plus a line saying what changes. Sources have no record name or bold line, and photos have no box. Some unlink buttons remove a link with no confirmation at all.

## What Changes

- **One shared layout.** `renderUnlinkConfirmContent` and `openUnlinkConfirm` in `shared/modals.js` own the dialog: a title (Remove link? unless the action has its own name), the record's name, the box with what is kept in bold and what changes below it, then Cancel and the red confirm button. Long names wrap.
- **Moved to it:** connected notes, connected files, connected sources, Archive-owned links (files and sources to people, places, events and notes), photos (including the main-photo warning), the photo tagging dialog's Remove tag, and the canvas Sync and sticky-note confirmations. The canvas ones stay native dialogs and keep Sync's deferred apply.
- **Confirmation added where it was missing:** the note editor's people, places and events, related notes, an event's files and sources on the person timeline, the canvas card's Family Tree link, and Make canvas-only on a canvas place.
- **Not changed:** removing a family relationship keeps its own dialog with the children choice, and removing from an album or collection or deleting stays separate. Picker selections are staged and saved together, so they keep no per-item confirmation.

## Decisions

Founder (17 Dec 2026): move all related dialogs to the shared design, and make sure each unlink item has a confirmation.

## Impact

`shared/modals.js`, `shared/relationship-forms.css`, the Notes, Archive, Albums, People and Geneograph unlink callers, and English and Russian strings in notes, archive, albums and geneograph. No data shapes change.
