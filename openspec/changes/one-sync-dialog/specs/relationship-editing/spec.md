## ADDED Requirements

### Requirement: Edit the parentage of a canvas line

The inspector of a single selected Geneograph parent-child line SHALL show Relationship details above Appearance, with one relationship type control for the parent or couple the line comes from, labelled with their names. A change SHALL apply to that child and every parent of the line's canvas family, as one undo step on the canvas, and SHALL NOT change Family Tree until the researcher applies it in Sync. When the recorded types of a couple differ, the control SHALL show Mixed until a type is picked.

#### Scenario: Change the type for a couple

- **WHEN** a researcher picks a type, including Unknown parentage, on a line that comes from a couple
- **THEN** both parents take that type for the child, the child's siblings stay unchanged, and Undo restores the previous types

#### Scenario: Reject a second biological father or mother

- **WHEN** Biological is chosen and a parent's sex already has a biological parent recorded for the child on the canvas, or two biological parents are already recorded
- **THEN** the types stay as they were and a message names the recorded parent or parents. Add parent on the canvas reads the same type for each parent

#### Scenario: Several lines selected

- **WHEN** more than one connection is selected
- **THEN** no parentage control is shown

## REMOVED Requirements

### Requirement: Edit parentage on a canvas parent-child line

**Reason**: A parent-child line now has one type for the parent or couple it comes from (#913), so the type can no longer be changed for one parent of a couple on its own.
**Migration**: Replaced by "Edit the parentage of a canvas line". No data change; a couple whose recorded types differ shows Mixed until a type is picked.
