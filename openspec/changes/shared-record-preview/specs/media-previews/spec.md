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
- **THEN** the image fits the dialog without scrolling, with its details beside it on wide screens and below it on narrow screens
- **AND** a note or document scrolls in the dialog body only, and the wheel scrolls it over the document content

#### Scenario: Preview in Profile
- **WHEN** a user selects a connected record in the People Profile explorer
- **THEN** the inline preview shows the record with Open full view and the same actions as the viewer, and a long note or document shows a clipped excerpt instead of scrolling inside the preview

#### Scenario: Preview in Notes
- **WHEN** a user clicks a photo, file, source or related note linked to the open note
- **THEN** the shared viewer opens in place over that section's records in sidebar order, offers Open in the record's module and Unlink, and leaves the note editor, its draft and scroll unchanged
