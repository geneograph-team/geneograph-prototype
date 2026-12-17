## Why

The Create, Edit and Canvas settings dialogs held a nested collection chooser. A collection typed there but not created was dropped on Save while the dialog reported success, Enter in its name field saved the canvas form, and a collection created there stayed after Cancel (#972).

## What Changes

- **Create, Edit and Canvas settings** hold only the canvas name and description. A canvas created inside a collection view still joins that collection.
- **Add to collections** on the library canvas menu opens the shared picker in membership mode, like Notes collections. New collection opens a small form; the collection is created only on Save and only while it is still ticked.
- Canvas settings inside the editor get no collection action; membership is managed from the library.

## Decisions

Founder (17 Dec 2026): separate canvas editing from collection membership; no Add to collections in the editor. The New collection form follows #973 when that lands.

## Impact

`geneograph-board-dialogs.js`, `geneograph-library.js` (menu, chooser removed), `library.css`, English and Russian strings, product tour copy.
