## Why

Linking dialogs grew apart: people, events, albums, collections and single-person choices each had their own dialog, and none showed at a glance what is already linked. In a project of thousands of people the founder needs to open a picker and see who is tagged right away (#986).

## What Changes

- **Linked first in every shared picker.** Photos, files, notes, sources, places, people, albums and collections open with a collapsible "Linked" section at the top, then Suggested where the dialog has suggestions, then everything. Ticking a record moves it to the section at once and unticking moves it back to the list, so each record is listed once. Half-ticked rows in bulk dialogs say "Partly added".
- **People** for notes, Archive files that are not images, several files and Archive sources use the shared picker with a cached person search. No New person button.
- **Events** keep the person-and-events dialog, with a "Linked events" entry first and the shared frame.
- **Single person** choices use the shared picker's choose-one mode; the current person shows first.
- **Albums and collections** use the shared picker's membership mode.
- Marking people on an Archive image does not change.

## Decisions

Founder (17 Dec 2026), after mockups: linked records first in every picker, no New person button, bulk dialogs can remove as well as add, events keep the two-pane layout, image tagging stays. Person search (#989) and inspector rows plus the Family Tree / People split (#990) are separate issues, built in this change.

## Impact

`src/shared/resource-picker*.js`, `entity-link-pickers.js`, Archive link dialogs, Albums and Notes membership dialogs, Places origins, Sync review, picker CSS, English and Russian strings.
