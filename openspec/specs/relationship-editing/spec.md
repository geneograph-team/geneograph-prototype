# Relationship editing

## Purpose

Define explicit, validated family choices and conservative editable defaults when connecting or creating relatives.

## Requirements

### Requirement: Set a child's preferred Tree parental family

Manage Relationships SHALL offer Automatic and Show this family by default for a child with more than one eligible Tree parental family. Reciprocal entries resolve to the same child and family. Saving a view preference uses the existing dirty state and save workflow, validates current project membership, and leaves relationship evidence unchanged.

#### Scenario: Edit a redundant recorded household

- **WHEN** a recorded parental family is redundant under the Tree selection rule
- **THEN** keep its relationship entries editable. Omit the Tree preference control on the redundant entry and display an existing mapped preference on its eligible containing household.

#### Scenario: Save a preference from a reciprocal entry

- **WHEN** a user saves a parental family preference from either side of the relationship
- **THEN** the other entry shows the same preference for that child, and other children's preferences remain independent.

### Requirement: Reciprocal explicit family choice
When connecting an existing Parent to a child, the UI SHALL present that parent's eligible partner families and a separate connect-parent-only choice. A selected family SHALL plainly identify that both people will become recorded parents. Exactly one eligible partner family SHALL default to “Both parents” and remain editable; multiple eligible families SHALL require deliberate selection.

#### Scenario: Parent with one partner family
- **WHEN** a researcher selects a parent who has one eligible partner family
- **THEN** that family is selected as “Both parents” by default, with the parent-only alternative still available

#### Scenario: Parent with two partner families
- **WHEN** a researcher selects a parent who has two eligible partner families
- **THEN** neither family is silently selected and Connect requires a choice

### Requirement: Validate all intended parent links

Relationship editing SHALL validate all proposed parent links before mutation and preserve recorded parentage and explicitly chosen roles.

#### Scenario: Connect or change parentage

- **WHEN** a parent link is proposed, a partner is added as parent or parentage is changed
- **THEN** the following rules apply:

    The connection SHALL validate all chosen parent links before mutation for cycles, duplicate links, project ownership, biological parent count and role conflicts. A parent-only choice SHALL NOT attach the parent's partner. The selected type SHALL apply to newly added parent links on explicitly selected parents; when an explicitly selected two-parent family reconciles an unambiguous existing single-parent link for the same child, the retained parent's recorded canonical parentage type (including Unknown parentage) SHALL be preserved and the selected type SHALL apply only to the new parent. When adding a partner as parent to the existing children of the unique single-parent family, inherit each child's recorded type from the existing parent, except for the already-recorded Biological parent case below. When a new parent is added to a unique eligible existing family, the selected child receives the chosen type and other existing children inherit the recorded type of the existing parent. Reject conflicting proposed links without partial writes. Existing ambiguous or non-biological parentage is not automatically rewritten. Parentage edits to Biological SHALL validate the same biological constraints. Preserve explicit source-family role hints in sibling isolation and explicit Add father/mother roles in possible-match links.

#### Scenario: Shared biological parent joins another household

- **WHEN** a person already recorded as a child's Biological parent in another family joins the child's single-parent household using the add-partner-as-parent operation
- **THEN** the joining person's link in the target household is Biological, the existing parent's type remains unchanged, and the same canonical child and parent IDs are reused. Preserve the original household unless the safe single-parent reconciliation below applies. Other children inherit parentage under the ordinary rule. Validate all intended links, including biological count by distinct person, role conflicts, project ownership and cycles, before mutation; reject the whole operation on conflict. Partner-only and other duplicate-link paths are unchanged.

#### Scenario: Reconcile redundant single-parent membership on partner attachment

- **WHEN** the joining biological parent has exactly one recorded source family for a child already in the target single-parent household, that source has no second parent, any explicit source role is compatible with the target, and the affected membership is free of authored payload and inbound references
- **THEN** move only the overlapping child membership into the target household, retaining Biological and the other parent's existing type. Preserve unrelated siblings; remove the source only if empty and unreferenced. Keep ambiguous, role-incompatible, two-parent and protected source records intact. Validate every intended link before mutation and roll back partner slots, role hints, affected family memberships, parentage and timestamps on a write failure. No bulk cleanup or evidence migration.

#### Scenario: Co-parent is already linked
- **WHEN** an explicitly selected two-parent family has exactly one already-recorded parent for the child and that retained parent-child link belongs to one unambiguous single-parent family without payload, evidence or inbound references (covering both Parent and reciprocal Child flows)
- **THEN** only the selected child's membership moves from that single-parent family to the chosen two-parent family, preserving the retained parent's canonical parentage type (including Unknown parentage) and any sibling memberships, applying the selected type only to the newly added parent, validating the resulting graph atomically before mutation, and removing the old single-parent family only if it becomes empty

#### Scenario: Co-parent reconciliation blocked
- **WHEN** both parents in the chosen two-parent family are already connected to the child, or the retained parent is linked to the child through a two-parent family or multiple families, or the source single-parent family carries payload, evidence or inbound references
- **THEN** the operation fails atomically with a localized explanation without merging families, moving evidence or adding duplicate parent links

### Requirement: Remove a partner relationship

Removing a partner relationship SHALL name both partners, change only the selected family, and behave the same from Edit person, Manage relationships and the Relatives list. When the family has children, the researcher SHALL choose which partner they stay with before confirming.

#### Scenario: Partners without children

- **WHEN** the removal of a childless partnership is confirmed
- **THEN** that family record is removed, and both people and their other families stay as recorded

#### Scenario: Partners with children

- **WHEN** a parent is chosen and the removal is confirmed
- **THEN** the same family record continues as that parent's single-parent family, keeping its ID, all children, their recorded types with that parent, linked birth evidence, notes and citations
- **AND** the other partner, their parentage types in this family and the couple's events are removed; a recorded child count stays with the children

#### Scenario: Say what goes with the partnership

- **WHEN** the couple's events have linked files, notes or source citations, or a childless family records its own notes, citations or media
- **THEN** the removal dialog says how many linked items lose their link and that the family's own records go with it

#### Scenario: Removal from Edit person

- **WHEN** the dialog opens from Edit person
- **THEN** it opens over the editor, and closing it without a removal returns to the editor with every unsaved value intact
- **AND** a confirmed removal is recorded at once, takes that relationship out of the editor and keeps the other unsaved values; the removal itself does not count as an unsaved change

#### Scenario: Cancelled or outdated removal

- **WHEN** the dialog is cancelled, closed or dismissed with Escape, or its family, partners or children changed after it opened
- **THEN** no record changes, an outdated request is explained, and a dialog opened from Manage relationships returns there

### Requirement: Preserve reciprocal paths and accessibility
Child-to-parent and sibling connections SHALL retain their behavior. The modal SHALL preserve EN/RU selection, keyboard semantics and matched label/control alignment at desktop widths.

#### Scenario: Search changes candidate
- **WHEN** another parent is selected after searching
- **THEN** the picker presents only that parent's eligible families and no stale selection is applied

### Requirement: Explicit selection
When neither sibling has a recorded parent, the selector SHALL offer unknown father, unknown mother and both unknown parents and state whether one or two records will be created.

#### Scenario: Both parents
- **WHEN** the researcher selects both unknown parents
- **THEN** the description explains that two parent records will be created for both siblings

### Requirement: Deferred canonical creation
Choosing an option SHALL NOT mutate records. On valid confirmation, only the intended parent(s) SHALL be created and both siblings SHALL be linked within one family using the explicitly selected relationship type.

#### Scenario: Mother-only adoptive selection
- **WHEN** unknown mother and Adoptive are selected and the connection is confirmed
- **THEN** exactly one mother record and one family with adoptive links to both children are created

### Requirement: Preserve recorded parents and validation
Existing recorded family choices SHALL be preserved. Stale or invalid unknown-parent selections, ancestry cycles and incompatible recorded parent links SHALL be blocked without creating duplicate People.

#### Scenario: Recorded parent appears
- **WHEN** a sibling acquires a recorded parent before a synthetic parent choice is confirmed
- **THEN** the synthetic parent selection is rejected

### Requirement: Conservative historical preselection
When creating a relative of a linked person in Family Tree/People or
Geneograph, the initial status SHALL be Deceased only when the anchor
person's latest possible birth year is at least 125 years before the
current year (parent/sibling/partner) or 140 years (child).

#### Scenario: An old parent
- **WHEN** Add parent opens with a linked person whose latest possible
  birth year meets the 125-year cutoff
- **THEN** Deceased is preselected for the new relative

### Requirement: Uncertain dates default to Living
Missing, invalid, or open-ended birth dates SHALL NOT establish the
Deceased preselection. Bounded ranges SHALL use their latest possible
year.

#### Scenario: Unbounded birth
- **WHEN** a linked person's birth is recorded as After 1880
- **THEN** Living stays preselected

### Requirement: Suggestion is editable, not evidence
The user SHALL be able to change the preselection. A suggested Deceased
status SHALL NOT create death dates or Places. Existing-person edits
SHALL preserve their existing status semantics.

#### Scenario: Override suggested status
- **WHEN** the user chooses Living before saving
- **THEN** the new relative is saved as Living

### Requirement: One parentage rule set for editing and validation

Relationship editing and detached project and board validation SHALL apply the same parentage rules. A person SHALL NOT be their own parent, and parent links SHALL NOT form a cycle. The editor SHALL check a proposed parent link in a fixed order: both people given, both available in the active project, not self-parentage, not already linked (for new links), then no descendant or ancestor loop.

#### Scenario: Editing and import reject the same parentage

- **WHEN** a researcher proposes making a person their own parent or ancestor, or an imported project or board file records such parentage
- **THEN** the editor blocks the link with its existing message and validation rejects the records, using the same self-parentage and cycle rules

### Requirement: Default parentage of a new parent link

When a parent or child is added or connected in Family Tree, People or Geneograph and the user picks no relationship type, the new parent link SHALL be Biological. When the parents already recorded for the child do not allow that, it SHALL be Unknown parentage, and the message confirming the connection SHALL also say why. A type the user picks SHALL be kept and validated as before.

#### Scenario: Draw a parent line on the canvas

- **WHEN** a line is drawn between a parent and a child without a conflicting biological parent
- **THEN** the parentage is Biological; a line from a couple records it for both parents

#### Scenario: A biological parent is not possible

- **WHEN** the child already has two biological parents, or one of the new parent's sex
- **THEN** the new link is Unknown parentage, the recorded links stay unchanged, and the connection message adds that another biological parent is already recorded. On a canvas line from a couple only the parent who conflicts stays unknown

#### Scenario: Add parent windows

- **WHEN** an Add parent window opens or its gender changes, and no type was picked
- **THEN** the type shows Unknown parentage while a recorded parent prevents Biological, and Biological otherwise

#### Scenario: A parent was deleted from the canvas

- **WHEN** the last card of a parent, or the line from that parent to the child, is deleted on the canvas
- **THEN** that parent no longer counts for the child on that canvas, and a new parent added there is Biological unless a remaining parent prevents it. A person who still has another card or line there keeps the link, Family Tree is unchanged, and Undo brings the link back

### Requirement: Edit the parentage of a canvas line

The inspector of a single selected Geneograph parent-child line SHALL show Relationship details above Appearance, with one relationship type control for the parent or couple the line comes from, labelled with their names. A change SHALL apply to that child and every parent of the line's canvas family, as one undo step on the canvas, and SHALL NOT change Family Tree until the researcher applies it in Sync.

#### Scenario: Change the type for a couple

- **WHEN** a researcher picks a type, including Unknown parentage, on a line that comes from a couple
- **THEN** both parents take that type for the child, the child's siblings stay unchanged, and Undo restores the previous types

#### Scenario: A couple with different recorded types

- **WHEN** the recorded types of the couple a line comes from differ
- **THEN** the control SHALL show Mixed until a type is picked

#### Scenario: Reject a second biological father or mother

- **WHEN** Biological is chosen and a parent's sex already has a biological parent recorded for the child on the canvas, or two biological parents are already recorded
- **THEN** the types stay as they were and a message names the recorded parent or parents. Add parent on the canvas reads the same type for each parent

#### Scenario: Several lines selected

- **WHEN** more than one connection is selected
- **THEN** no parentage control is shown
