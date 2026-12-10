## Why

Add to canvas existed only for People and Family Tree. Issue #595 lets Albums photos, Places and Archive images join a Geneograph board through the same chooser and transfer, split into #746 (Albums, owns the shared transfer), #747 (Places) and #748 (Archive images).

## What Changes

- `openGeneographBoardChooser` takes an item descriptor (kind, ids, availability, description, "already on board" test, texts and a `prepare` step) instead of person IDs. `geneoPeopleTransferItems` keeps People and Family Tree behavior, counts and texts.
- `geneoAddItemsToBoard` is the one commit: source and board checks, stale board rejection, placement beside existing content, a new board inserted only on success, cancel/abort, one history step, open the board, select and focus the added and already-present nodes. People keep their ELK family layout; other items use `geneoTransferGridLayout` (near-square, at most four columns, sized by the nodes and on the snapping grid).
- Albums: Add to canvas in the photo "..." menu, the inspector menu and the selection toolbar. Photos become image nodes with `imageRef: { scope: 'project', id }` and no crop. Repeat adds skip photos already on the board and select them.
- The image inspector link reads Open in Albums.
- Later in this change: Places (#747) and Archive images (#748).

## Decisions

Founder decisions on #595 (10 Dec 2026): repeat adds skip and select existing nodes; Archive adds images only; Places included; Notes stay with #25; source navigation is Open in Albums, Open in Places and Open in Archive.

## Impact

Geneograph transfer and layout, Albums menus and selection toolbar, People callers. Board records gain no new shape for photos; project photo references already exist.
