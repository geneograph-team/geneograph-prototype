## Why

Six dialog and popover openers were between 341 and 989 lines long. Each one mixed state, markup and event binding in one closure, so reading or changing one part meant reading the whole opener (#708).

## What Changes

- `openNoteCollectionsModal`, `openPlacesRouteMenu`, `openGeneographPlaceModal`, `openArchiveCreateFolderModal`, `openAddPhotosModal` and `openArchiveItemActionsPopover` become short orchestrators over named top-level `*State`, `*Markup` and `bind*` helpers.
- Each opener's mutable `let`s become one state object (`pickerState`, `routeState`, `mapSearch`, `folderPicker`, `uploads`).
- Behaviour, markup and records do not change.

## Impact

- Code: `notes/collections-links.js`, `places/route-picker.js`, `geneograph/geneograph-place-picker.js`, `archive/archive-create-dialogs.js`, `albums/dialogs.js`, `archive/archive-link-dialogs.js`.
- Tests: the folder-submit check in `tests/archive/test-archive-keyboard.cjs` now loads `bindArchiveCreateFolderSubmit`.
- Docs: `doc/code-style.md` describes the opener pattern.
