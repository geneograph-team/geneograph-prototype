## Why

Issue #644 (approved 11 Dec 2026) replaces the plain yellow album folder with a tile that shows a photo, and lets a user choose an album's cover. Issue #762 groups action menus with dividers and icons; the Albums photo menus ship with #644 because adding "Make album cover" would make the flat photo menu nine items long.

## What Changes

- Shared grouped action menus (#762): `renderActionMenuGroups()` in `src/shared/anchored-menus.js` and `.app-action-menu-*` group, divider and heading styles in `src/shared/controls.css`. Empty groups are dropped, so menus never show leading, trailing or double dividers. The Geneograph object context menu uses them with unchanged visuals.
- Albums photo and inspector menus are grouped: view and edit, use elsewhere, "In this album" (album view only), Delete.
- Founder, 11 Dec 2026: roll #762 out to every action menu. The Albums sidebar and tag menus, People row, saved view, Review center and insight menus, Places, saved place filter and map context menus, Notes and note collection menus, Archive file, folder, source, bulk and add menus, board and board collection menus, the Project menu and the Publish draft menu use the shared renderer with icons; Delete is last in the danger style. Short menus get icons without dividers. The map context and Publish draft menus move to the shared anchored positioning so wider labels stay in view.
- Albums may carry an optional `coverPhotoId` that must name a photo currently in the album. Without a valid one, the album shows its automatic preview: the member photo with the newest `createdAt`, then the lowest `id`.
- Folder-pocket tile: folder back and tab, the cover photo through the shared derived preview, and the front flap over its lower 40%. An empty album shows a plain folder of the same footprint.
- Edit album gains a Cover row (preview, mode, hint, Choose photo…, Use automatic) applied on Save. The nested cover picker reuses the project cover picker grid, shows only this album's photos, has search, a live tile preview and an Automatic first tile, and no upload or crop.
- The photo menu inside an album offers Make album cover or Stop using as cover, applied at once with a toast.
- Removing a photo from an album, album picker removals and permanent photo deletion clear the matching covers. Validation, the data contract and the sample data (`al-family`, `al-grandma`, `al-portraits`) follow.

## Decisions

Founder, 11 Dec 2026: tile option A (photo in the folder pocket), automatic preview by newest `createdAt`, sample covers pre-selected, grouped menu as a separate shared issue implemented alongside #644. Not included: a sidebar "Change cover…" item and a Cover badge on photo cards.

## Not in this change

Choice and value pickers keep their own patterns: sort, page size, gender, connection style and purpose, arrows and patterns, shapes, content type, creation pattern, Manage relative type, the Family Tree person and parental family pickers. The Geneograph toolbar overflow menu mirrors the toolbar and keeps its order, and the board export menu keeps its note; both already carry icons.

## Impact

Albums browser, Edit album dialog, action menus in every module, `media-and-album-model.js`, the media/album read index, `validation.js`, sample data, `albums` catalogs and `doc/project-data-contract.md`.
