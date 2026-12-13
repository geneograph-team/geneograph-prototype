## Record

`person.profile.biography` is `{ body, bodyDelta, updatedAt }`, or null or absent when empty. `body` is the plain text of `bodyDelta`. Clearing the text stores null. Unchanged sample text is localized through the shared sample provenance. Formatting that maps exactly keeps the original sample text; any other edit of a translated sample adopts the text the user sees.

## One editor

`src/modules/people/biography.js` owns reading, saving and one live editor, mounted by the Profile, the person panel or the Notes pane. Leaving the module, choosing another person or pressing Done only closes it, since text is already saved. A view that is drawn again mid-edit keeps the editor open and restores the cursor when nothing else took focus.

A click outside closes the editor only after its own handler has run, and only the biography section or card is drawn again, so menus and dialogs opened by that click keep their anchor.

## GEDCOM

GEDCOM 5.5.1 defines note text as the submitter's comments or opinions, and 7.0 as a catch-all that may include research notes; neither has a biography. In seven real exports (MyHeritage, Agelong Tree, Familio), most `INDI.NOTE` text is transcribed records and links, and only a few percent describe the person's life. Nothing in the file tells the two apart, so every note stays a Note.

## Read model

Saves notify a `biographies` read domain, so typing does not rebuild people, relationship or insight results. The list of biographies depends on `people` and `biographies`.

## Notes

Biographies join the filtered list as derived entries with a `biography:<personId>` ID. They are never note records, so note lookups, counts, pickers and bulk actions do not see them.
