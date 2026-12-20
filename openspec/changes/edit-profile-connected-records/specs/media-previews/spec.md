## ADDED Requirements

### Requirement: Edit connected records from Profile
Edit on a photo, Archive file, source, place or note connected to a People profile SHALL open that record's editor over the profile, without changing the module or adding a history entry. Save SHALL draw the profile again with its selection, open sections and scroll; Cancel SHALL change nothing.

#### Scenario: Save an edit
- **WHEN** a user edits a connected record from the inline preview or the full viewer and saves
- **THEN** the record keeps its project, links and validation, the profile shows the change, and focus returns to Edit

#### Scenario: Edit a note
- **WHEN** a user chooses Edit on a connected note
- **THEN** an Edit note dialog changes its title and rich-text body as the Notes editor stores them, keeps the checklist, collections and links, and asks before discarding unsaved changes; Open still opens Notes

#### Scenario: Edit a place
- **WHEN** a user edits a connected place from the profile
- **THEN** the Places editor offers typed coordinates without Choose on map, and Show on map still opens Places
