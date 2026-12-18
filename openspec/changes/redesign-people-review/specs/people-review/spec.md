## ADDED Requirements

### Requirement: Actionable review
The People queue and inspector SHALL offer contextual correction actions, searchable results and a permanent Dismissed section.

#### Scenario: Compare two people
- **WHEN** a user compares a possible duplicate
- **THEN** the dialog shows both identities, aligned facts, a brief match explanation and Profile, Family Tree and edit actions for each person
- **AND** only differing recorded values are highlighted, absent facts are muted and shared relatives are paired by person ID
- **AND** choosing Different people dismisses the finding reversibly without merging records
- **AND** this also works for a finding that the current search hides

#### Scenario: Merge two people
- **WHEN** a user chooses Merge in the comparison and picks the person to keep
- **THEN** only differing values are listed, each with the value that stays, and other facts of the removed person are added unless unticked
- **AND** the dialog names the relatives and the number of linked records that move, and gives the reason when a merge is refused
- **AND** nothing changes before the user confirms; afterwards the kept person's profile opens and the findings are evaluated again

#### Scenario: Compare relatives
- **WHEN** the two people have relatives
- **THEN** shared and other relatives use the same aligned two-column rows, with shared relatives marked inline on both sides
- **AND** a person without any relatives of that kind shows Not recorded once, in the quiet empty-value style and level with the other person's first relative

#### Scenario: No active findings
- **WHEN** every finding is dismissed or its rule is off
- **THEN** the empty message and the Dismissed section with its restore actions are both shown

#### Scenario: Open a linked person
- **WHEN** the user activates any part of a linked person's card outside its actions menu
- **THEN** that person's profile opens
- **AND** hovering highlights the whole card without underlining the name, and keyboard focus stays visible

#### Scenario: Review parental dates
- **WHEN** the user chooses Edit dates for a parent and child
- **THEN** the user can correct the relevant dates together with shared genealogy date controls
- **AND** invalid or stale input leaves both records unchanged

#### Scenario: Correct marriage age
- **WHEN** a young marriage warning is opened for correction
- **THEN** the user can edit the flagged participant’s birth and the specific marriage date
- **AND** saving preserves non-date fields and requests a fresh review

### Requirement: Warning rule settings
The Review rules dialog SHALL switch warnings per project and list the always-active contradictions in a section that starts collapsed. The sidebar count SHALL follow rule changes, dismissals and restores at once.

#### Scenario: Switch a warning off
- **WHEN** the user switches a warning rule off
- **THEN** the list and the sidebar count lose its findings without navigation, and a count of zero is hidden
- **AND** a notice offers Manage rules and Hide, and a hidden notice returns after the next rule change

### Requirement: Independent parent age rules
The project SHALL support separate warnings for biological parents younger than 14 or older than 50 when the child was born.

#### Scenario: Open older settings
- **WHEN** the combined warning was disabled
- **THEN** both new warnings start disabled
- **AND** earlier dismissals remain effective for unchanged evidence
