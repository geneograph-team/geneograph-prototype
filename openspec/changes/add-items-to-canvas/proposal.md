## Why

Add to canvas existed only for People and Family Tree. Issue #595 lets Albums photos, Places and Archive images join a Geneograph board through the same chooser and transfer, split into #746 (Albums, owns the shared transfer), #747 (Places) and #748 (Archive images).

## What Changes

- `openGeneographBoardChooser` takes an item descriptor (kind, ids, availability, description, "already on board" test, texts and a `prepare` step) instead of person IDs. `geneoPeopleTransferItems` keeps People and Family Tree behavior, counts and texts.
- `geneoAddItemsToBoard` is the one commit: source and board checks, stale board rejection, placement beside existing content, a new board inserted only on success, cancel/abort, one history step, open the board, select and focus the added and already-present nodes. People keep their ELK family layout; other items use `geneoTransferGridLayout` (near-square, at most four columns, sized by the nodes and on the snapping grid).
- Albums: Add to canvas in the photo "..." menu, the inspector menu and the selection toolbar. Photos become image nodes with `imageRef: { scope: 'project', id }` and no crop. Repeat adds skip photos already on the board and select them.
- The image inspector link reads Open in Albums.
- Places: Add to canvas in the place menu, used by list rows and the inspector. Places become place nodes with `placeRef: { scope: 'project', id, fallbackName }` and automatic size. Places has no multi-selection, so there is no bulk action.
- Archive: image nodes accept `imageRef: { scope: 'archive', id }` for Archive files of kind `img` in the same project. Validation, normalization and image resolution accept it; .ggboard export embeds the image; deleting an Archive file first converts its board nodes to board-local copies, or deletes nothing when the image is unavailable. Add to canvas is in the file menu, the inspector and the selection menu, only when images are included, and Open in Archive returns to the file.

## Decisions

Founder decisions on #595 (10 Dec 2026): repeat adds skip and select existing nodes; Archive adds images only; Places included; Notes stay with #25; source navigation is Open in Albums, Open in Places and Open in Archive.

## Impact

Geneograph transfer, layout, image resolution and export; Albums, Places and Archive menus; Archive deletion; People callers. Board records gain the `archive` image reference scope, documented in the [data contract](../../../doc/project-data-contract.md).
