## Why

The question asked before unsaved changes are lost looked different in each editor (#1085). Photo, file, note and relationship editors put the title and message side by side, person editors stacked them, and pickers opened a tall dialog that filled the screen on phones.

## What Changes

- **One confirmation.** `openDiscardChangesConfirm` in `shared/modals.js` draws a compact card over the open editor: the title, the message below it, then Continue editing and a red Discard changes. On phones it is a bottom sheet as tall as its content.
- **Moved to it:** photo details, Archive file details, notes, relationships, adding and editing a person (also on the canvas and in the media viewer), the profile photo, and every picker with its create forms and event links. Each keeps its own title and message.
- **Same wording:** pickers say Continue editing instead of Keep editing.
- **Not changed:** when an editor counts as changed, and what saving does. Leaving changed project settings keeps its own dialog with Save, now without the empty space and as a sheet on phones. Diagnostics recordings keep their own question.

## Decisions

Founder (21 Dec 2026): approved the mockup of the shared confirmation.

## Impact

`shared/modals.js`, `shared/controls.css`, the callers above, and English and Russian strings in common, people and shared. No data shapes change.
