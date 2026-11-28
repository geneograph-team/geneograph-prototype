# Archive previews and presentation

## Requirements

### Requirement: Bounded Archive previews

Archive SHALL hydrate Details, Icons and Image filmstrip previews with display-sized derivatives through the shared media preview runtime, using its folder-local policy for jobs and storage. The full-resolution viewer SHALL continue to use the original document source. The current folder-local buffer SHALL retain at most 256 cached results, 4 MiB encoded derivatives, 100 mounted derivative images and one running generation job. No original-document URL is owned by this buffer.

#### Scenario: Switch between preview layouts

- **WHEN** a supported image becomes visible in Details, Icons or the Image filmstrip and then switches layout in the same Archive folder/view, project and size tier
- **THEN** the layouts reuse a compatible derivative while the viewer can display the original resolution. Details keeps its compact file-type badge until an image derivative is ready and preserves it for unsupported, failed and non-image files.

#### Scenario: Stale or failed preview

- **WHEN** a preview is unsupported, fails, or finishes after its target has left the current project or view
- **THEN** the current tile keeps its generic fallback and cannot receive the stale preview

#### Scenario: Scroll through a collection larger than the cache

- **WHEN** a preview leaves the near-viewport window
- **THEN** retain its mounted derivative until mount or cache capacity is needed; scrolling back within the retained buffer SHALL keep the same image node without generating a derivative again
- **AND** on pressure detach least-recently-used offscreen elements, restoring their generic placeholders; retain encoded derivatives until their own cache budget requires eviction
- **AND** never revoke a URL while its image remains mounted; protect near-viewport leases, waiting if no safe slot is available

#### Scenario: Cached preview while generating another thumbnail

- **WHEN** a compatible cached thumbnail becomes needed during another generation job
- **THEN** restore it without waiting for that job, subject to the mounted-element limit; prioritize actual viewport misses over near-viewport prefetch

#### Scenario: Leave an Archive folder

- **WHEN** the active Archive folder/view, project or module changes
- **THEN** cancel obsolete preview work, detach mounted previews and release owned cached derivatives; stale callbacks SHALL NOT populate the new scope
- **AND** layout changes within the same folder retain compatible encoded derivatives

#### Scenario: Authored thumbnail of an oversized original

- **WHEN** a distinct supported small authored thumbnail is available for a document whose original exceeds the thumbnail-source budget
- **THEN** the thumbnail may be hydrated using its own observable dimensions and source size rather than the original's metadata, without opening the oversized original for preview generation

### Requirement: Retained desktop single selection

Archive SHALL retain rows and tile image nodes during compatible desktop single-file selection.

#### Scenario: Select another file

- **WHEN** a user selects another file in the same desktop list and the selection and inspector composition are compatible
- **THEN** Archive updates selection and inspector state while keeping unaffected list and preview nodes mounted

#### Scenario: First compatible desktop selection

- **WHEN** a file is first selected in an ordinary desktop list without an active draft or bulk composition change
- **THEN** the existing list and previews are retained, the selection state and select-all affordance are synchronized, and the inspector alone is replaced

### Requirement: Responsive Archive presentation

Ordinary Details and Icons list rendering SHALL construct only the active desktop or mobile variant. A breakpoint transition SHALL rebuild the applicable presentation while preserving canonical selection and compatible focus/scroll behavior. An active file edit or rename SHALL retain its input DOM across breakpoint changes. The existing Image viewer retains its independent presentation and resize behavior.

### Requirement: Immediate Archive keyboard browsing

The active file workspace SHALL be keyboard-ready on entry, layout switch, folder opening, preview dismissal and result refresh without an initial click or Tab. Preserve valid current selection; when no item is selected the first directional key selects the first eligible item. Do not steal focus or keys from independent active controls.

Details SHALL navigate Up/Down through the displayed list. Icons SHALL navigate Left/Right/Up/Down according to the actual visual grid, with narrow list presentation following its displayed order. Enter SHALL open the selected file's existing preview or explicitly open a selected folder. Image SHALL navigate Left/Right through its ordered image sequence without requiring focus on a clicked preview. Boundaries SHALL NOT wrap. Keep selection, inspector, focus and scroll synchronized and retain compatible list nodes and preview derivatives. Preserve guarded edits, modified shortcuts, nested controls, menus, dialogs, text entry and other modules.

### Requirement: Create folder without navigation

Successful Archive folder creation SHALL close the creation dialog, refresh the current location and give localized success feedback, without automatically opening the new folder, changing location/filter/history, or redirecting to a chosen parent. Explicit folder opening and existing validation/ownership semantics remain available.
