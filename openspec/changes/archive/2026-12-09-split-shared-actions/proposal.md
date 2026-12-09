## Why

`src/shared/shared-actions.js` (4,179 lines) mixed project dates and covers, continuation and navigation, project dialogs, anchored menus, modals, toasts, rich text and central note normalization. Every review of one of those owners meant reading the whole file.

## What Changes

The file becomes nine classic scripts named for their owners. They take its former position in `src/index.html`, and code moves in its original order without edits. Behavior is unchanged, so this change has no delta specs.

## Non-goals

- No merge of the two menu positioning helpers here (CR-059). That is a separate change.
- No change to modal focus, Escape or menu lifecycle behavior.
