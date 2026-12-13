## Record

`person.profile.biography` is `{ body, bodyDelta, updatedAt }`, or null or absent when empty. `body` is the plain text of `bodyDelta`. Clearing the text stores null. Unchanged sample text is localized through the shared sample provenance. Formatting that maps exactly keeps the original sample text; any other edit of a translated sample adopts the text the user sees.

## One editor

`src/modules/people/biography.js` owns reading, saving and one live editor, mounted by the Profile, the person panel or the Notes pane. Leaving the module, choosing another person or pressing Done only closes it, since text is already saved. A view that is drawn again mid-edit keeps the editor open and restores the cursor when nothing else took focus.

A click outside closes the editor only after its own handler has run, and only the biography section or card is drawn again, so menus and dialogs opened by that click keep their anchor.

## GEDCOM

Seven real exports (MyHeritage, Agelong Tree, Familio) were checked. MyHeritage and Agelong Tree write the person's free text as `INDI.NOTE`, with no title or type; one MyHeritage tree has up to seven per person. Familio has none. Families, events and places use their own `NOTE`, which keep their mapping. No file uses shared note records, so the shared rule follows the GEDCOM structure, not a sample.

## Read model

Saves notify a `biographies` read domain, so typing does not rebuild people, relationship or insight results. The list of biographies depends on `people` and `biographies`.

## Notes

Biographies join the filtered list as derived entries with a `biography:<personId>` ID. They are never note records, so note lookups, counts, pickers and bulk actions do not see them.
