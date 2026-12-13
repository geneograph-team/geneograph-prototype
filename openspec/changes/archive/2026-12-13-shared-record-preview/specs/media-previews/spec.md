## ADDED Requirements

### Requirement: Shared read-only record preview

Photos, Archive files, notes and sources SHALL preview through one shared read-only renderer and full viewer. A caller SHALL pass the record kind, its ordered same-category items, the project and its own actions; it SHALL keep its own record query, selection and restoration. The viewer SHALL read each record again by project before showing it and SHALL show an unavailable message for a deleted or foreign record. The preview SHALL NOT change records.

#### Scenario: Step through records
- **WHEN** a user opens the full viewer and presses Previous, Next, Left or Right
- **THEN** the viewer cycles through the caller's items in order with a position count, the buttons are disabled for a single record, and keys owned by an embedded PDF, an editable field, a menu or another dialog do not step

#### Scenario: Act on the record
- **WHEN** a user chooses an action in the viewer header, such as Open in Albums, Archive or Notes, Edit or Unlink
- **THEN** the viewer closes, the caller restores its selection, and the action runs with the record shown

#### Scenario: Fit images and scroll documents
- **WHEN** the viewer shows a photo or an image file
- **THEN** the image fits the dialog without scrolling, top-aligned with its details beside it on wide screens and below it on narrow screens
- **AND** photo and file details use one labelled list (Description, Date, Albums) with no file type label
- **AND** a note or document scrolls in the dialog body only, and the wheel scrolls it over the document content

#### Scenario: Preview in Profile
- **WHEN** a user selects a connected record in the People Profile explorer
- **THEN** the inline preview shows the record with Open full view and the same actions as the viewer, and a note or document fills the height beside the record list, fading out only when it is cut off, instead of scrolling inside the preview

#### Scenario: Connected sections in Profile
- **WHEN** a person has no records of one or more kinds
- **THEN** the explorer still lists Photos, Archive, Notes, Places and Sources with their counts, an open empty section shows a short localized message, and every section except Places keeps its own add action in its header
- **AND** with no connected records at all there is no preview pane

#### Scenario: Preview linked records in other modules
- **WHEN** a user clicks a linked photo, file, note or source in a person panel, the Places inspector, an Archive inspector or the Albums photo detail
- **THEN** the shared viewer opens in place over that list's records in order, offers Open in the record's module and, where the list can unlink, Unlink through the list's own confirmation
- **AND** the current module, selection and scroll stay as they were

#### Scenario: Preview in Notes
- **WHEN** a user clicks a photo, file, source or related note linked to the open note
- **THEN** the shared viewer opens in place over that section's records in sidebar order, offers Open in the record's module and Unlink, and leaves the note editor, its draft and scroll unchanged
