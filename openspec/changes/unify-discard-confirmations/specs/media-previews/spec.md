## ADDED Requirements

### Requirement: Confirmed discard of unsaved changes

Every editor and picker that asks before losing unsaved changes SHALL use one shared confirmation over the open dialog: a title, the message below it, then Continue editing and a red Discard changes. It SHALL appear only when something changed, and never twice at once. Leaving changed project settings keeps its own dialog, which can also save.

#### Scenario: Continue editing
- **WHEN** a user closes a changed editor or picker and chooses Continue editing, presses Escape or clicks outside the confirmation
- **THEN** the editor is unchanged, with its values, selection and scroll, and focus returns to the control that had it

#### Scenario: Discard changes
- **WHEN** the user chooses Discard changes
- **THEN** the editor closes without saving, a create form returns to the picker under it, and an action that was waiting for the answer, such as opening another relative, goes on

#### Scenario: Keyboard and screen size
- **WHEN** the confirmation opens
- **THEN** Continue editing has the focus and Tab stays between the two buttons
- **AND** on a phone it is a bottom sheet as tall as its content, above any dialog, and long text wraps
