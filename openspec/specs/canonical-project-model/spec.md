# Canonical project model

## Purpose

Define core project identity, validation, family and evidence invariants. [Project data contract](../../../doc/project-data-contract.md) owns authored fields, detached preparation and future backup requirements.

## Requirements

### Requirement: One canonical authored project graph

The prototype SHALL maintain one authored project record model with stable project-scoped record identities and separate board-local identities. The Whiskerfield sample SHALL author that model directly, without obsolete internal compatibility records, dual representations or seed-time repair of canonical authored data.

#### Scenario: Start a canonical project

- **WHEN** the prototype initializes the authored Whiskerfield fixture
- **THEN** all project-owned references resolve within that project
- **AND** timeline rows and UI display values are derived without modifying authored Archive, Notes or Source evidence
- **AND** no legacy internal schema conversion is necessary

### Requirement: Strict structured dates and image regions

Every canonical structured genealogy date SHALL reject unknown outer fields as well as invalid or unknown nested date parts. Photo and Archive person-region rectangles SHALL contain only normalized x, y, width and height coordinates; unexpected properties SHALL be rejected with record/field diagnostics.

#### Scenario: Unexpected nested input

- **WHEN** a detached import candidate contains an unrecognized date field or tagged image-region property
- **THEN** validation reports the affected owner and field without changing live records

### Requirement: Archive places reference project Places

Archive file place links SHALL use project-scoped Place IDs, not a parallel unlinked document-place text field.

#### Scenario: Link a file to a place

- **WHEN** the researcher links or changes an Archive file place
- **THEN** the selected Place record is referenced within the same project
- **AND** adding, unlinking or merging places preserves valid file links without inventing text-only place records

### Requirement: Detached strict project draft validation

The project draft validator SHALL reject unsupported shapes, duplicate/missing IDs, incorrect types, invalid genealogy and board graphs, and dangling or cross-project structured references before changing live project data.

#### Scenario: Invalid import candidate

- **WHEN** project metadata or any included collection is malformed
- **THEN** validation returns field/owner diagnostics
- **AND** the live project remains unchanged
- **AND** no partial project commit or evidence pruning occurs

### Requirement: Family identity and parentage preservation

Family records SHALL remain distinct even when partners overlap. They SHALL support single-parent families, multiple family memberships per child and per-parent parentage kinds without manufacturing biological links.

#### Scenario: Multiple family memberships

- **WHEN** a child belongs to more than one recorded family
- **THEN** edits, relationship projections and Geneograph Sync preserve each explicit family identity and parent-child type
- **AND** targeted unlink removes only the chosen membership

#### Scenario: Delete a person

- **WHEN** a researcher deletes people
- **THEN** only families they were a partner or child in change, and every other family and its events stay as recorded, in the same project and in others
- **AND** a family with one partner left ends like a removed partnership: it becomes a single-parent family that keeps its children, its own notes, citations and media and a recorded child count, and drops the couple's events, so a later partner or child never inherits them
- **AND** a family with no partner left is removed, and a one-parent family left without children is removed only when nothing else is recorded in or linked to it

### Requirement: Atomic person merge

Merging two people of one project SHALL keep the chosen record's ID, apply the picked value of each differing field, carry the other facts with their evidence, move family links, and repoint every project reference to the removed person. The complete result SHALL pass detached project validation before any record changes.

#### Scenario: Merge complementary records
- **WHEN** one person records a value the other does not
- **THEN** the merged person has that value unless the user picked the empty side

#### Scenario: Same partner in both records
- **WHEN** both people have a family with the same partner and at most one of the two families has its own content
- **THEN** one family remains with that content and the children of both
- **AND** links to the timeline rows of the removed family follow to the remaining one

#### Scenario: Contradicting families
- **WHEN** the people are partners or parent and child, or the merge would create a parent cycle, contradicting parentage, new extra biological parents, or two authored partnerships with the same partner
- **THEN** the merge is refused with the reason and nothing changes

#### Scenario: Invalid result
- **WHEN** the merged project does not pass validation
- **THEN** no record, link or session state changes

#### Scenario: Review after a merge
- **WHEN** two people are merged
- **THEN** review decisions about only one of them follow to the merged person, decisions about the pair end, and findings are evaluated again

### Requirement: Edit Person keeps recorded facts

Edit Person SHALL show every recorded Baptism and Religion record, including one that holds only notes, sources, media, an address or an imported restriction, and SHALL save recorded values such as "Unknown" or "-" unchanged. Removing a fact card SHALL remove only the record that card showed.

#### Scenario: Save an unrelated change

- **WHEN** a researcher edits a person whose Baptism records only a source, or whose cause of death is "Unknown", and changes only the name
- **THEN** the Baptism, its evidence links and the cause of death stay as recorded

### Requirement: Edit and Add Person save all or nothing

Edit Person and Add Person SHALL leave every record as it was when any step of a save fails or a connection is refused, Places created for the form included. A death place SHALL be resolved, and a Place created for it, only for a deceased person. A gender change SHALL be refused when it would give a child two biological mothers or two biological fathers through a parent whose family does not record their role.

#### Scenario: A save step fails

- **WHEN** a step of an Edit Person save fails after names, dates or Places were written
- **THEN** the person, their families, linked records and Places are as before, and the dialog says nothing was saved

#### Scenario: Gender change conflicts with a biological parent

- **WHEN** a child's biological father is edited to female while the child has a biological mother
- **THEN** the save is refused with a message naming the child

### Requirement: Stable derived event evidence

Derived events SHALL remain reproducible from authored fact/family identities, and regeneration SHALL preserve valid Source, Archive and Notes references. Removing a truly deleted target SHALL not prune unrelated valid evidence.

#### Scenario: A timeline row is off for a while

- **WHEN** a row stops being shown while its person, family or fact still exists, for example a person changes from Deceased to Unknown, or a child moves to another family when one parent is unlinked
- **THEN** Notes, Archive and Source links to it stay, or follow the child's birth to the new family, and resolve again once the row returns

#### Scenario: Change a relationship event type

- **WHEN** a recorded family event changes its type without changing its identity
- **THEN** regenerated timeline data uses the stable event ID and updated type
- **AND** its valid evidence links still resolve

### Requirement: Safe board/Tree synchronization

Geneograph Sync SHALL stage only selected intended changes, validate the resulting project graph and provide exact rollback while preserving project-only records and board-local identity.

#### Scenario: Preview and apply selected changes

- **WHEN** a researcher stages an individual fact or relationship transfer
- **THEN** preview does not mutate either side
- **AND** apply changes only the approved target records
- **AND** rollback restores the previous state without removing unrelated links

### Requirement: Session-only grouped recent activity

Project activity SHALL preserve committed session-only events with project-scoped grouping and deletion-safe labels.

#### Scenario: Record project activity

- **WHEN** a project mutation commits, sample activity is displayed or a project is deleted
- **THEN** the following rules apply:

    Project activity SHALL record real committed mutations as session-only `sampleData.activity` entries excluded from durable backup exports (`#332`) and removed when a project is deleted. Whiskerfield sample entries SHALL carry `provenance: 'sample'` metadata without any visible UI badge, and ordinary events SHALL group per project, local calendar day, category, and action (with board updates coalesced per board per day), preserving label snapshots for deleted records so earlier and deletion rows remain visible as non-clickable unavailable entries.

    The project menu SHALL open Activity, a page of its own: every row under its day with its time on the left, and the details of the chosen row beside the list, with the records it is about, their times when they differ, and a link to each record that still exists. Below 901 px the details SHALL cover the list after a row is chosen, with a way back that returns the focus to the row. Recent activity on the overview SHALL have the same days and rows, and on the start page the day SHALL stand before the project name under each entry; a row of the overview opens Activity on its details. The page SHALL NOT offer AI filters, old values or Undo, which this demo does not have.

#### Scenario: Grouped daily activity and deletion safety

- **WHEN** multiple records in the same project, category, and action are mutated on the same local day and one is later deleted
- **THEN** they coalesce into one daily group with child target deduplication
- **AND** deleting a project removes all associated activity rows
- **AND** deleted individual targets render with preserved labels as non-clickable unavailable entries instead of broken links

### Requirement: Notifications of new problems

The bell in the top bar SHALL tell only what still needs the user, from real data.

#### Scenario: New problems in the open project

- **WHEN** the consistency check of the open project has found active problems that the Review center has not shown in this session
- **THEN** the bell SHALL have a dot until its list was opened, and the list SHALL have one line with their number that opens the Review center
- **AND** the line SHALL go once the Review center was shown, without any way to mark it as read, and an empty list SHALL say that nothing needs the user

### Requirement: Session-derived genealogical insights and persistent review decisions

Computed consistency findings and scan state SHALL remain session-derived and bound to `projectReadGeneration` (`shared/project-insights.js`), while authored per-project warning rule toggles (`project.reviewSettings`) and evidence-fingerprinted dismissal decisions (`sampleData.reviewDismissals`) SHALL persist as project-owned data validated by `prepareProjectDraft` without emitting Recent activity rows.

#### Scenario: Evidence-aware dismissal

- **WHEN** a consistency finding is dismissed and unrelated facts change
- **THEN** the ID-independent `evidenceFingerprint` preserves the dismissal
- **AND** changing the finding’s underlying dates or biological parentage reactivates it

### Requirement: Valid rich-text line spacing

Project validation SHALL accept line spacing on rich text in notes, biographies and canvas text only as `lineHeight` with the text value `1`, `1.15`, `1.5` or `2`.

#### Scenario: Unsupported spacing

- **WHEN** a draft paragraph has another `lineHeight` value, or a number instead of text
- **THEN** validation reports that attribute and prepares no records

### Requirement: Valid person biography

Project validation SHALL accept a missing or null biography, or a record holding nonempty plain text, matching supported rich text and a valid timestamp. Other shapes SHALL be rejected.

#### Scenario: Text does not match its formatting

- **WHEN** a draft biography's plain text differs from its rich text
- **THEN** validation reports the biography field and prepares no records
