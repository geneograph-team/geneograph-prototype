## Why

Issue #644 (approved 11 Dec 2026) replaces the plain yellow album folder with a tile that shows a photo, and lets a user choose an album's cover. Issue #762 groups action menus with dividers and icons; the Albums photo menus ship with #644 because adding "Make album cover" would make the flat photo menu nine items long.

## What Changes

- Shared grouped action menus (#762): `renderActionMenuGroups()` in `src/shared/anchored-menus.js` and `.app-action-menu-*` group, divider and heading styles in `src/shared/controls.css`. Empty groups are dropped, so menus never show leading, trailing or double dividers. The Geneograph object context menu uses them with unchanged visuals.
- Albums photo and inspector menus are grouped: view and edit, use elsewhere, "In this album" (album view only), Delete.
- Albums may carry an optional `coverPhotoId` that must name a photo currently in the album. Without a valid one, the album shows its automatic preview: the member photo with the newest `createdAt`, then the lowest `id`.
- Folder-pocket tile: folder back and tab, the cover photo through the shared derived preview, and the front flap over its lower 40%. An empty album shows a plain folder of the same footprint.
- Edit album gains a Cover row (preview, mode, hint, Choose photo…, Use automatic) applied on Save. The nested cover picker reuses the project cover picker grid, shows only this album's photos, has search, a live tile preview and an Automatic first tile, and no upload or crop.
- The photo menu inside an album offers Make album cover or Stop using as cover, applied at once with a toast.
- Removing a photo from an album, album picker removals and permanent photo deletion clear the matching covers. Validation, the data contract and the sample data (`al-family`, `al-grandma`, `al-portraits`) follow.

## Decisions

Founder, 11 Dec 2026: tile option A (photo in the folder pocket), automatic preview by newest `createdAt`, sample covers pre-selected, grouped menu as a separate shared issue implemented alongside #644. Not included: a sidebar "Change cover…" item and a Cover badge on photo cards.

## Not in this change

Grouping the action menus of other modules (follow-up commits under #762).

## Impact

Albums browser, Edit album dialog, photo menus, `media-and-album-model.js`, the media/album read index, `validation.js`, sample data, `albums` catalogs and `doc/project-data-contract.md`.
