## ADDED Requirements

### Requirement: Panel groups and locked objects on the canvas

Delete SHALL follow the actual selection, not the current tool. A panel SHALL be selected together with its contents only by a selection box around the whole panel or by Select all. Delete and Cut SHALL NOT remove locked objects or the contents of a locked panel.

#### Scenario: Select and delete a panel group
- **WHEN** a user draws a selection box around a whole panel, or uses Select all, and presses Delete
- **THEN** the panel and its visible, unlocked contents, including those of nested panels, are shown as selected on the canvas and in the items list and are removed together in one Undo step without a confirmation
- **AND** locked and hidden contents are not selected and stay on the canvas outside the panel, and project records are not changed

#### Scenario: Select and delete only the panel
- **WHEN** a user selects a panel by its border, title or row in the items list and presses Delete
- **THEN** only the panel is removed and its contents stay
- **AND** switching tools does not change the selection

#### Scenario: Remove a locked selection
- **WHEN** a user deletes or cuts a selection that contains locked objects
- **THEN** the locked objects stay and the others are removed
- **AND** when everything selected is locked, nothing changes, the selection stays and a message says to unlock it
