# Notes

## Purpose

Define Note search, retained editor and history, and scoped bulk management.

## Requirements

### Requirement: Independent bulk selection

Notes SHALL keep independent bulk checkbox selection and ordinary browser selection.

#### Scenario: Operate the Notes browser

- **WHEN** a user checks notes or navigates ordinary note rows
- **THEN** the following rules apply:

    The Notes browser SHALL keep its existing search/filter/sort controls and
    reserve a stable leading checkbox column in each note row. The favourite
    action SHALL precede the individual More action on the right. On fine-pointer
    hover devices idle checkboxes SHALL be hidden by opacity, revealed on row
    hover or focus within the row, and visible on all rows during active bulk
    selection. Touch/coarse-pointer devices, including hybrid devices, SHALL
    retain visible controls. The 16px row checkbox glyph SHALL align with the
    first title line without shifting text or action positions. Use shared
    checkbox styling and accessible labels rather than a new checkbox skin.

    Checking a note SHALL NOT open it or change the current editor. The opened
    note retains its active-card styling independently of the subtle bulk
    selection tint. Shift-click selects a range in current filtered/sorted
    order. A contextual action bar SHALL appear only with active selection,
    above the scrolling list, with selected count, select all matching results
    (including indeterminate state) and clear selection. Escape clears
    selection in the browser without taking editor or modal shortcuts.

    Selection SHALL be project, collection/view and linked-context local,
    retain eligible records through compatible refreshes and sorting, prune
    excluded records and clear on module exit or context change. The open
    editor and its scroll/content SHALL remain independent of checked notes.

#### Scenario: Check a different note

- **WHEN** a user checks a row while another note is open
- **THEN** bulk selection changes independently of the editor and follows the current result context

### Requirement: Scoped bulk note management

Notes bulk actions SHALL affect only the intended selected notes and preserve staged cancellation.

#### Scenario: Manage selected notes

- **WHEN** a user opens or applies a contextual bulk action
- **THEN** the following rules apply:

    The contextual bar SHALL expose Favourite, Collection, Archive, Duplicate,
    Add to canvas, permanent Delete and Clear on one row in place of the
    toolbar. Labels SHALL shorten to icons as the list narrows; when the icons
    do not fit either, every action except Delete and Clear SHALL move into a
    More actions menu. Explicit add/remove favourite
    and archive/unarchive choices SHALL affect only applicable notes and
    report actual affected counts. Collection management SHALL use the existing
    picker with checked/unchecked/indeterminate membership and selected-note
    counts, preserve untouched partial and unrelated memberships, and stage
    new bulk collections until Save. Cancel SHALL NOT commit staged bulk changes.

    Actions SHALL capture project, context and selected IDs, revalidate visible
    targets before mutation, and reject stale targets rather than operate on
    hidden or cross-project subsets. Batch operations SHALL preserve unrelated
    records and use one scoped invalidation and render where applicable.
    Duplication uses existing single-note copy semantics without navigating
    away from the open editor. Permanent deletion SHALL confirm once with
    count and irreversibility, clean note relationships and source/legacy
    links consistently with single deletion, and safely close a deleted
    note's editor. The current board model has no note-backed node type.
    No new persistent record schema or global undo mechanism is introduced.

#### Scenario: Cancel a staged collection change

- **WHEN** the user cancels or the selected targets become stale
- **THEN** no staged membership changes are committed and unrelated records remain unchanged

### Requirement: Notes editor history

Notes SHALL expose accessible Undo and Redo through the active Quill history and existing save flow.

#### Scenario: Use Notes history controls

- **WHEN** a rich-text edit changes the active note or the user requests Undo or Redo
- **THEN** the following rules apply:

    Notes SHALL expose accessible Undo and Redo buttons at the start of its
    rich-text toolbar. They SHALL use the active Quill instance's History
    and existing canonical user-change save flow, keeping stored plain text
    and Delta synchronized. Controls reflect available history and preserve
    native editor shortcuts. Compatible refreshes SHALL retain the editor
    instance and history; note switches and incompatible content replacement
    SHALL isolate history per record and remove stale listeners on teardown.
    Other rich-text editors and the plain-text fallback SHALL remain unchanged.
    New controls SHALL support EN/RU, existing theme tokens and responsive
    keyboard and touch interactions.

#### Scenario: Undo a rich-text edit

- **WHEN** the active Quill history action is invoked
- **THEN** plain text and Delta remain synchronized, with history isolated to the active note

#### Scenario: Format localized sample notes

- **WHEN** a user formats an unchanged built-in sample note in either interface language
- **THEN** a formatting-only edit SHALL preserve its canonical plain text and sample translation eligibility, and equivalent Delta runs SHALL NOT trigger a save. Uniform formatting of translated lines and exact formatting of untranslated text SHALL be preserved. Partially formatted original lines SHALL retain their original text rather than approximate translated character positions. For a partial translated selection that cannot be represented exactly in the original, the user SHALL explicitly choose whether to adopt the entire formatted displayed note as authored text or cancel and restore the preceding editor formatting. Cancellation SHALL NOT modify the canonical record. Other authored notes SHALL continue ordinary editing and history behavior.

### Requirement: Notes search freshness

Notes search SHALL preserve full-result matching across current note text, linked resource and person labels, related notes and collection names. A retained linked-resource projection SHALL remain scoped to the active project and current language.

#### Scenario: Edit a linked record

- **WHEN** a linked person or resource label changes in the active Notes project
- **THEN** the next compatible query uses fresh labels within the active project and language

### Requirement: Long note lists

The Notes browser SHALL present every matching note in one continuous list, without numbered pages, and SHALL keep only a bounded run of rows around the visible part in the page. Counts, search, sorting and bulk selection SHALL apply to the complete list.

#### Scenario: Scroll a long list

- **WHEN** a user scrolls a list of more than 100 notes
- **THEN** the following rows appear as they come into view, the scrollbar reflects the whole list, and visible rows do not jump

#### Scenario: Return to a place in a long list

- **WHEN** a user opens a note, changes it, or goes back to Notes after scrolling far down
- **THEN** the list stays at the same scroll position with its rows shown

#### Scenario: Select across rows that are not shown

- **WHEN** a user selects all notes, or a range whose start has scrolled out of view
- **THEN** every note in the current order is included, and its checkbox is checked when its row appears

### Requirement: Compatible Notes editor continuity

Compatible refreshes SHALL retain the connected Notes editor and its editing state.

#### Scenario: Refresh editor ownership

- **WHEN** the note, project, language or browser results change
- **THEN** the following rules apply:

    Compatible refreshes of the same open note SHALL retain the connected editor and its editing state when project, record, content and language are compatible. Incompatible selection/content or leaving Notes SHALL release the previous editor. Body edits SHALL update the row excerpt and date, and save feedback SHALL belong to the selected canonical note without stale callbacks affecting another editor. Person-link validation SHALL use project-scoped eligible IDs while preserving canonical link semantics. See [Search and shared pickers](../person-search/spec.md) for native input continuity.

#### Scenario: Refresh an open note

- **WHEN** a compatible search or result update leaves the same note open
- **THEN** the editor instance and editing state remain; incompatible content or selection releases obsolete listeners

### Requirement: Confirm rich-text color formatting

Shared rich-text color and highlight formatting SHALL commit only on Apply to the captured current text selection.

#### Scenario: Confirm or discard text formatting

- **WHEN** a Notes or Geneograph user opens a text or highlight color picker
- **THEN** the following rules apply:

    The shared rich-text editor SHALL preserve its existing text and highlight palettes and default/removal choices while requiring Apply to format the captured current text selection. Cancel, Escape, outside dismissal, changed content or an obsolete editor discard the color draft. Apply is one Quill user-format operation, isolated from adjacent history changes where History supports it. The shared behavior also applies to Geneograph rich-text editors.

### Requirement: Set line spacing

The shared rich-text toolbar SHALL offer line spacing of Default, 1, 1.15, 1.5 and 2 for the current or selected paragraphs, in Notes, biographies and Geneograph text. Text without a chosen spacing SHALL look as before.

#### Scenario: Space paragraphs

- **WHEN** a user chooses a line spacing
- **THEN** it applies to every selected paragraph, headings and list items included, can be undone, and stays after saving, in read mode, on the canvas and when a sticky and its note are synced

#### Scenario: Return to the default

- **WHEN** a user chooses Default or clears formatting
- **THEN** the paragraph stores no line spacing

### Requirement: Link web addresses in notes

Web addresses in text pasted into a Note SHALL become links, by the same rule as biographies, without changing the text. Typed addresses stay as typed.

#### Scenario: Paste a web address into a note

- **WHEN** a user pastes text containing an http, https or www address into a Note
- **THEN** the address becomes a link, trailing punctuation stays outside it, and existing links are kept

### Requirement: Biographies view

Notes navigation SHALL offer All notes, Favourites, Biographies and Archived, in that order. Only the Biographies view SHALL list biographies, and it SHALL list nothing else; the chosen view alone decides the kind of record. Biographies SHALL NOT count as notes or take bulk, favourite, archive or collection actions.

#### Scenario: Switch between notes and biographies

- **WHEN** a user opens Biographies, or any other Notes view or collection
- **THEN** that navigation item is active, Biographies lists only biographies, and every other view lists only notes

#### Scenario: Search and filter biographies

- **WHEN** a user searches, sorts or filters by person in Biographies
- **THEN** biographies match on the person's name or the text, and on their own person

#### Scenario: Keep filters a biography does not have

- **WHEN** a place, source, collection or connection filter was set in a note view and the user opens Biographies
- **THEN** only the People filter is offered, applied and counted there, and the other choices apply again in the note views

#### Scenario: Show no biographies

- **WHEN** the project has no biographies
- **THEN** the empty state says to write one on a person's profile, and Biographies offers no Add note action

#### Scenario: Open a biography

- **WHEN** a user opens a biography row
- **THEN** the pane shows the person, Open profile and the editable biography
