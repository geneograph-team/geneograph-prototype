## ADDED Requirements

### Requirement: Canvas collections in the shared picker

The Create, Edit and Canvas settings dialogs SHALL edit only a canvas's name and description and SHALL NOT change its collections. Add to collections on the library canvas menu SHALL open the shared picker in membership mode, showing current collections first. A collection created from the picker SHALL be created only on Save while still selected.

#### Scenario: Editing a canvas keeps its collections

- **WHEN** a user changes a canvas name in Edit canvas or Canvas settings and saves
- **THEN** the name changes and the canvas stays in exactly the collections it was in

#### Scenario: New collection is kept only on Save

- **WHEN** a user opens Add to collections, creates a collection with New collection and then cancels the picker
- **THEN** no collection is created and the canvas membership is unchanged

#### Scenario: Membership changes save together

- **WHEN** a user unticks one collection, ticks another and creates a third, then saves
- **THEN** the canvas leaves the first, joins the second and the new collection, and the new collection exists in the project
