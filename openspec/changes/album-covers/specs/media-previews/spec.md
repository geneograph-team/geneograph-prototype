## ADDED Requirements

### Requirement: Album covers and folder tiles

An album MAY name a cover photo, which SHALL be a photo of the same project that is currently in the album. Otherwise the album SHALL show its automatic preview, the member photo with the newest `createdAt` and then the lowest `id`. Album tiles SHALL show the preview in a folder pocket through the shared derived previews, never a full-resolution decode. Cover changes SHALL store only the reference and SHALL NOT change, copy or delete photos.

#### Scenario: Show album tiles
- **WHEN** the Albums browser lists albums
- **THEN** each album with photos shows its cover or automatic preview between the folder back and the front flap, with its name and count
- **AND** an empty album shows a plain folder of the same size, and a missing image shows the generic fallback

#### Scenario: Choose a cover in Edit album
- **WHEN** a user opens Edit album and chooses a photo or Automatic in the nested cover picker
- **THEN** the Cover row previews the choice, and the album changes only on Save; Cancel discards it
- **AND** the picker lists only that album's photos, with search, a live tile preview and Automatic as its first tile, and no upload or crop

#### Scenario: Make a cover from the photo menu
- **WHEN** a user chooses Make album cover or Stop using as cover from a photo's menu inside an album
- **THEN** the album's cover changes at once and a toast confirms it; the action appears only in album view, in the "In this album" group

#### Scenario: Photo leaves the album
- **WHEN** the cover photo is removed from the album or permanently deleted
- **THEN** the album's cover reference is cleared and the album falls back to its automatic preview, while the photo's other albums keep their own covers

### Requirement: Grouped action menus

Action menus SHALL use the shared grouped menu renderer and styles, with an icon on every item; choice and value pickers are not action menus. Groups SHALL be separated by one divider, empty groups SHALL be dropped so no leading, trailing or double divider appears, headings SHALL NOT be focusable, and dividers SHALL use the separator role. Grouping SHALL NOT change any action's behavior or the menu's keyboard model.

#### Scenario: Open an Albums photo menu
- **WHEN** a user opens a photo's ⋯ menu in the grid, list or inspector
- **THEN** the actions appear with icons in view and edit, use elsewhere, "In this album" (inside an album only) and Delete groups, with Delete last in the danger style

#### Scenario: Open an action menu in another module
- **WHEN** a user opens an action menu in People, Places, Notes, Archive, boards, Projects or Publish
- **THEN** every item shows an icon, related items share a group, a destructive item comes last in the danger style, and a menu of two or three items has no dividers

#### Scenario: Open a choice picker
- **WHEN** a user opens a sort, page size, gender, connection, shape or other value picker
- **THEN** it keeps its own picker pattern and is not grouped
