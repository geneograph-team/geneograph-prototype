## 1. Shared grouped menus (#762)

- [x] 1.1 Shared group, divider and heading styles and `renderActionMenuGroups()`; empty groups dropped
- [x] 1.2 Geneograph object context menu on the shared styles with unchanged visuals
- [x] 1.3 Albums photo and inspector menus grouped with icons; "In this album" only in album view

## 2. Album covers (#644)

- [x] 2.1 Optional `album.coverPhotoId`, automatic preview by newest `createdAt` then `id`, read index and helpers
- [x] 2.2 Folder-pocket tile with shared derived previews; plain folder for empty albums; mobile scale
- [x] 2.3 Edit album Cover row applied on Save, Cancel discards; nested picker with search, live preview and Automatic tile
- [x] 2.4 Make album cover / Stop using as cover in the "In this album" group, applied at once with a toast
- [x] 2.5 Cover cleanup on album removal, picker removals and permanent deletion
- [x] 2.6 Validation, data contract, sample covers, English and Russian strings

## 3. Verification

- [x] 3.1 Invariant checks: menu groups, automatic preview order, cover cleanup and validation round trip
- [x] 3.2 Build, catalog and literal-key checks, maintained suite
- [x] 3.3 Agent browser spot checks of the Albums browser, Edit album, the picker and the menus
- [ ] 3.4 Founder visual QA in EN/RU, light/dark, keyboard and mobile
