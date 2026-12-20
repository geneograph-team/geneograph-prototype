# Albums, Archive and shared media presentation

## Purpose

Define bounded derivative ownership and the retained preview, browsing, tagging and presentation behavior of Albums and Archive.

## Requirements

### Requirement: Shared preview lifecycle and identity

Media preview consumers SHALL share the bounded derivative generation slot and preserve source identity and lease ownership.

#### Scenario: Generate and retain derivatives

- **WHEN** a supported media preview is requested, reused, superseded or released
- **THEN** the following rules apply:

    Archive Details/Icons/filmstrip, Albums Grid/List/inspector and upload staging SHALL share one preview generation slot. The runtime owns source validation, stale-target cancellation, encodes, display-size derivative URLs, LRU storage, mounted-image leases, and disposal. Adapter policy owns source resolution and eligibility, location, layout, diagnostics, and tiers. Portraits share local source validation and keep their specialized crop, face-region, cache and generation policies. Full-resolution viewers continue to use original sources.

    Cache identity SHALL use record identity, source and size revision, and tier, without serializing an inline original into a key or DOM attribute. Offscreen mounts may stay warm until resource pressure. If a generated derivative cannot fit because entry or encoded-byte capacity is unavailable under protected leases, the runtime SHALL remember the required encoded size and keep the target blocked until both limits can be satisfied using safely reclaimable entries. Unchanged or insufficient capacity SHALL NOT trigger repeated original opens, decode or encode. Warm compatible derivatives remain restorable subject to mount limits; eligible blocked targets resume when capacity genuinely permits, respecting focus/viewport priority and stale-target checks. Eviction SHALL detach all lease holders before revocation. A source replacement or project/module exit SHALL invalidate obsolete targets. An asynchronous completion SHALL check target and scope before mounting. Supported sources are local blob and image data URLs and same-origin HTTP(S). Unsupported, oversized or failed previews keep their fallback.

#### Scenario: Capacity is blocked by active leases

- **WHEN** a generated derivative exceeds currently reclaimable capacity
- **THEN** the target waits for enough safe capacity instead of reopening the original repeatedly, and stale completion never mounts in another scope

### Requirement: Loading and unavailable photos

Albums SHALL tell a photo that is still loading apart from a photo that cannot be shown.

#### Scenario: Open photos whose previews are not ready

- **WHEN** a photo's preview is queued, being prepared, or released and waiting to load again
- **THEN** its place shows a quiet photo icon without the "Image unavailable" message

#### Scenario: A photo cannot be shown

- **WHEN** a photo has no supported source, or its preview failed or exceeds the limits
- **THEN** its place shows the "Image unavailable" message

### Requirement: Albums preview budgets and sizing

Albums SHALL bound preview cache and mounted work while retaining compatible derivatives.

#### Scenario: Manage Albums preview demand

- **WHEN** a photo viewport, page or presentation mode changes
- **THEN** the following rules apply:

    Archive retains its folder-local policy. Albums retains compatible derivatives across pages and modes within a project, with limits of 256 cache entries, 16 MiB encoded bytes, 120 mounted preview images, and at most 160 pending cold targets plus 160 warm restores. A frame mounts at most six warm derivatives. Grid detailed card mounts use separate layout policy with a 128-card retained buffer and up to six observer-driven preparations per frame. Focus can request a preview ahead of prefetch. Albums uses alpha-capable WebP at 128 px for List, 384 px for Grid and 512 px for the inspector before a device scale of up to 2. Scaling SHALL preserve the source aspect and SHALL NOT upscale. Guardrails cap source metadata at 48 Mi pixels and 24 MiB, check known inline payload size, and reject oversized decoded dimensions before canvas drawing.

#### Scenario: Demand exceeds the Albums buffer

- **WHEN** a user scrolls across a large photo result
- **THEN** visible demand takes priority, mounts and cache remain within the defined limits, and compatible derivatives can be reused

### Requirement: Media preview diagnostics

Diagnostics SHALL report measured decode, generation and queue timing, source category, outcomes, mounts and cache limits without including asset locations or claiming browser memory. Archive retains its existing diagnostic field meanings.

#### Scenario: Observe preview work

- **WHEN** Detailed recording observes actual generation or cache activity
- **THEN** only measured resource counters, timings and source categories are reported without asset locations or claims of resident memory

### Requirement: Display-sized media previews and retained interactions

Albums SHALL use bounded display-sized previews and retain compatible Grid, List and inspector interactions.

#### Scenario: Update media presentation

- **WHEN** the user changes selection, view or visible preview demand
- **THEN** the following rules apply:

    Ordinary Grid, List and inspector previews SHALL use the shared media preview runtime with bounded work and warm reuse. The Grid SHALL retain its justified layout. List SHALL retain its page-size controls, ordering, complete current page and pagination. Compatible selection, favorites and inspector changes SHALL retain unaffected rows/cards, previews, scroll and observers. Changes to filtered membership or order SHALL refresh the owning result. Full-resolution lightbox and tagging SHALL use the original source. See the shared preview lifecycle and sizing requirements above.

#### Scenario: Select a different photo

- **WHEN** a compatible Albums selection changes without changing result membership or order
- **THEN** unaffected cards, previews and scroll remain mounted; original viewers still use the original source

### Requirement: Keyboard browsing and sticky List header

The photo workspace SHALL support immediate keyboard browsing and retain the List header.

#### Scenario: Browse photos by keyboard

- **WHEN** the Albums workspace owns keyboard input
- **THEN** the following rules apply:

    The Albums photo workspace SHALL accept unmodified arrows immediately when it owns keyboard input. List moves through the displayed page with Up/Down. Grid uses the current justified row for horizontal movement and chooses the closest horizontal center in the adjacent row for vertical movement. Enter opens the existing photo viewer through the edit guard. Keep selection, retained cards, inspector, keyboard focus and scroll in sync. Independent controls and bulk selections retain their semantics. The sticky List header SHALL stay above scrolling previews and row controls.

#### Scenario: Navigate the photo workspace

- **WHEN** the workspace owns unmodified arrow or Enter input
- **THEN** selection follows the actual List or justified Grid geometry and Enter opens the existing guarded viewer

### Requirement: Albums grid and tagging result continuity

Albums SHALL preserve full ordered results and compatible card/selection continuity while preparing detail on demand.

#### Scenario: Refresh Albums results

- **WHEN** a user searches, filters, resizes or tags photos
- **THEN** the following rules apply:

    Albums SHALL retain the full ordered photo result for search, filtering, scrolling and selection while preparing detailed grid cards on demand. Compatible resizing SHALL preserve the current card instances. Albums and Archive tagging SHALL rank the full eligible population and display up to 8 suggestions for empty search and up to 10 matches for active search. When matches exceed the cap, the modal SHALL display the shown and total counts and a refinement hint. Cancel and Escape SHALL leave tagging in the same viewer while preserving the image view and committed data. Selecting a face area SHALL select the associated person. Region and primary-photo actions SHALL retain existing canonical update and confirmation semantics.

    Empty search SHALL label the capped suggestions as Suggested people. Search SHALL exclude already-tagged, deleted and foreign-project candidates before ranking and applying the display cap. No pagination or Show more action extends the capped candidate list. Cancelling tagging and selecting a face area SHALL NOT create a tag or undo committed tags or regions; keyboard activation of an existing face area SHALL use the same transition. Archive SHALL preserve its existing owner refresh behavior and omit primary-profile-photo controls.

#### Scenario: Search beyond initial suggestions

- **WHEN** an eligible untagged person is outside the initial suggestions
- **THEN** search ranks the full eligible population but displays only the capped result window with appropriate counts and refinement guidance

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

#### Scenario: Cross a breakpoint during rename

- **WHEN** an Archive file rename is active when the viewport changes
- **THEN** the input DOM is retained; ordinary non-editing views build only the active variant

### Requirement: Immediate Archive keyboard browsing

The active Archive workspace SHALL accept keyboard browsing immediately and preserve valid selection.

#### Scenario: Navigate files

- **WHEN** Archive opens, refreshes, changes layout or dismisses a preview
- **THEN** the following rules apply:

    The active file workspace SHALL be keyboard-ready on entry, layout switch, folder opening, preview dismissal and result refresh without an initial click or Tab. Preserve valid current selection; when no item is selected the first directional key selects the first eligible item. Do not steal focus or keys from independent active controls.

    Details SHALL navigate Up/Down through the displayed list. Icons SHALL navigate Left/Right/Up/Down according to the actual visual grid, with narrow list presentation following its displayed order. Enter SHALL open the selected file's existing preview or explicitly open a selected folder. Image SHALL navigate Left/Right through its ordered image sequence without requiring focus on a clicked preview. Boundaries SHALL NOT wrap. Keep selection, inspector, focus and scroll synchronized and retain compatible list nodes and preview derivatives. Preserve guarded edits, modified shortcuts, nested controls, menus, dialogs, text entry and other modules.

#### Scenario: Enter Archive or switch layouts

- **WHEN** the file workspace becomes active without an initial click
- **THEN** unmodified arrows navigate the displayed order or geometry and Enter uses the existing guarded preview or folder action

### Requirement: Create folder without navigation

Successful Archive folder creation SHALL close the creation dialog, refresh the current location and give localized success feedback, without automatically opening the new folder, changing location/filter/history, or redirecting to a chosen parent. Explicit folder opening and existing validation/ownership semantics remain available.

#### Scenario: Create a folder

- **WHEN** folder creation succeeds
- **THEN** the dialog closes, the current location refreshes and localized feedback appears without redirecting the user

### Requirement: Safe DOCX document previews

Archive, record previews and the Resource Picker SHALL render documents through one shared read-only renderer, so DOCX content passes the same HTML sanitization policy before insertion. Mammoth external file access SHALL remain disabled. The policy SHALL use DOMPurify's HTML profile, forbid iframe, object, embed and form elements, and remove href and target attributes. Ordinary supported text, formatting, tables, lists and embedded images remain previewable.

#### Scenario: Preview a converted DOCX
- **WHEN** any preview path receives converted DOCX HTML
- **THEN** the shared sanitizer removes unsafe content before insertion and preserves supported inert document content

#### Scenario: Preview a document in the Resource Picker
- **WHEN** a user previews a PDF, DOCX, TXT, CSV or XLSX file in the file picker
- **THEN** it shows the same content, empty-document and failure states as the Archive viewer, and Download becomes available once the original has loaded
- **AND** a file in another format shows its description or the localized download hint, with Download when an original exists

### Requirement: Shared read-only record preview

Photos, Archive files, notes and sources SHALL preview through one shared read-only renderer and full viewer. A caller SHALL pass the record kind, its ordered same-category items, the project and its own actions; it SHALL keep its own record query, selection and restoration. The viewer SHALL read each record again by project before showing it and SHALL show an unavailable message for a deleted or foreign record. The preview SHALL NOT change records.

#### Scenario: Step through records
- **WHEN** a user opens the full viewer and presses Previous, Next, Left or Right
- **THEN** the viewer cycles through the caller's items in order with a position count, the buttons are disabled for a single record, and keys owned by an embedded PDF, an editable field, a menu or another dialog do not step

#### Scenario: Act on the record
- **WHEN** a user chooses an action in the viewer header, such as Open in Albums, Archive or Notes, Edit or Unlink
- **THEN** the viewer closes, the caller restores its selection, and the action runs with the record shown

#### Scenario: Fit images and scroll documents
- **WHEN** the viewer shows a photo or an image file
- **THEN** the viewer uses the Resource Picker's preview: a photo's date and the Zoom out, Fit and Zoom in controls above, the complete image centered and fitted to the free height, and its details below, with the title in the dialog header
- **AND** each record opens at Fit; zooming starts from the fitted size, stays between 10% and 400% of the image's real size, and scrolls the image when it is larger than the stage; the zoom controls never step records
- **AND** photo and file details use one labelled list (Description, Date, Albums) with no file type label; the full view leaves out Date, which it shows above the photo
- **AND** a note or document scrolls in the dialog body only, and the wheel scrolls it over the document content

#### Scenario: Pan a PDF by dragging
- **WHEN** a PDF page in the Archive viewer, the full record viewer or the file picker is larger than the area that scrolls it, and the user drags the page with the primary mouse button
- **THEN** the area that scrolls the page moves with the pointer on both axes within its bounds, without drawing the page again, showing a grab cursor before and a grabbing cursor during the drag
- **AND** releasing the button, inside or outside the page, cancelling the pointer or closing the viewer ends the drag; touch, pen, other buttons and modified clicks keep their usual behavior, and inline previews do not pan

#### Scenario: Preview in Profile
- **WHEN** a user selects a connected record in the People Profile explorer
- **THEN** the inline preview shows the record with Open full view and the same actions as the viewer, and a note or document fills the height beside the record list, fading out only when it is cut off, instead of scrolling inside the preview

#### Scenario: Connected sections in Profile
- **WHEN** a person has no records of one or more kinds
- **THEN** the explorer still lists Photos, Archive, Notes, Places and Sources with their counts, an open empty section shows a short localized message, and every section except Places keeps its own add action in its header
- **AND** with no connected records at all there is no preview pane

#### Scenario: Preview linked records in other modules
- **WHEN** a user clicks a linked photo, file, note or source in a person panel, the Places inspector, an Archive inspector or the Albums photo detail
- **THEN** the shared viewer opens in place over that list's records in order, offers Open in the record's module and, where the list can unlink, Unlink through the list's own confirmation
- **AND** the current module, selection and scroll stay as they were

#### Scenario: Preview in Notes
- **WHEN** a user clicks a photo, file, source or related note linked to the open note
- **THEN** the shared viewer opens in place over that section's records in sidebar order, offers Open in the record's module and Unlink, and leaves the note editor, its draft and scroll unchanged

### Requirement: Text and CSV document encoding and columns

TXT and CSV previews and CSV import checks SHALL decode UTF-16 by byte order mark, then valid UTF-8, then Windows-1251 or Windows-1252 by byte pattern. CSV SHALL use whichever of comma, semicolon or tab gives consistent columns, keep quoted delimiters inside cells and treat a one-column file as valid. Long plain text SHALL render in steps as the reader scrolls.

#### Scenario: Preview a semicolon CSV
- **WHEN** a user previews a CSV exported with semicolons, such as from Russian Excel
- **THEN** the table shows each field in its own column, with the first row as headings

#### Scenario: Preview legacy Russian text
- **WHEN** a user previews a TXT or CSV file saved in Windows-1251
- **THEN** Cyrillic text reads correctly instead of replacement characters

#### Scenario: Preview a very long text file
- **WHEN** a TXT file is longer than one rendering step
- **THEN** the first step appears at once and the next steps are appended as the reader scrolls near the end

### Requirement: XLSX workbook previews

Archive, record previews and the Resource Picker SHALL show an XLSX workbook as read-only tables, one sheet at a time, with a sheet switcher when there is more than one sheet. Cells SHALL show saved values: dates in the reader's language, TRUE or FALSE, saved formula results and empty cells. A sheet SHALL show its first 200 columns with a note when more exist, and rows SHALL render in steps as the reader scrolls. The workbook reader SHALL load on first use.

#### Scenario: Preview a multi-sheet workbook
- **WHEN** a user opens an XLSX with several sheets
- **THEN** the first sheet shows as a table with the first row as headings, and choosing another sheet in the switcher shows that sheet

#### Scenario: Preview an empty sheet or workbook
- **WHEN** the selected sheet, or the whole workbook, has no cells
- **THEN** the viewer shows the localized empty state instead of a blank table

### Requirement: Album covers and folder tiles

An album MAY name a cover photo, which SHALL be a photo of the same project that is currently in the album. Otherwise the album SHALL show its automatic preview, the member photo with the newest `createdAt` and then the lowest `id`. Album tiles SHALL show the preview in a folder pocket through the shared derived previews, never a full-resolution decode. Cover changes SHALL store only the reference and SHALL NOT change, copy or delete photos.

#### Scenario: Show album tiles
- **WHEN** the Albums browser lists albums
- **THEN** each album with photos shows its cover or automatic preview between the folder back and the front flap, with its name and count
- **AND** an empty album shows a plain folder of the same size, and a missing image shows the generic fallback

#### Scenario: Choose a cover in Edit album
- **WHEN** a user opens Edit album and chooses a photo or Automatic in the nested cover picker
- **THEN** the Cover row previews the choice, and the album changes only on Save; Cancel discards it
- **AND** the picker lists only that album's photos, with search, a live tile preview and Automatic as its first tile, and no upload or crop

#### Scenario: Make a cover from the photo menu
- **WHEN** a user chooses Make album cover or Stop using as cover from a photo's menu inside an album
- **THEN** the album's cover changes at once and a toast confirms it; the action appears only in album view, in the "In this album" group

#### Scenario: Photo leaves the album
- **WHEN** the cover photo is removed from the album or permanently deleted
- **THEN** the album's cover reference is cleared and the album falls back to its automatic preview, while the photo's other albums keep their own covers

### Requirement: Grouped action menus

Action menus SHALL use the shared grouped menu renderer and styles, with an icon on every item; choice and value pickers are not action menus. Groups SHALL be separated by one divider, empty groups SHALL be dropped so no leading, trailing or double divider appears, headings SHALL NOT be focusable, and dividers SHALL use the separator role. Grouping SHALL NOT change any action's behavior or the menu's keyboard model.

#### Scenario: Open an Albums photo menu
- **WHEN** a user opens a photo's ⋯ menu in the grid, list or inspector
- **THEN** the actions appear with icons in view and edit, use elsewhere, "In this album" (inside an album only) and Delete groups, with Delete last in the danger style

#### Scenario: Open an action menu in another module
- **WHEN** a user opens an action menu in People, Places, Notes, Archive, boards or Projects
- **THEN** every item shows an icon, related items share a group, a destructive item comes last in the danger style, and a menu of two or three items has no dividers

#### Scenario: Open a choice picker
- **WHEN** a user opens a sort, page size, gender, connection, shape or other value picker
- **THEN** it keeps its own picker pattern and is not grouped

### Requirement: Confirmed link removal

Every action that removes a link between two records SHALL ask first in one shared Remove link dialog: a title, the record's name, a box with what is kept in bold and what changes below it, then Cancel and a red confirm button. Confirming SHALL remove only that link; cancelling SHALL change nothing. Family relationship removal, album or collection membership and deletion keep their own dialogs.

#### Scenario: Remove a link
- **WHEN** a user chooses Remove link for a note, file, source, photo, person, place, event or related note linked to another record
- **THEN** the dialog names the record, says that neither record is deleted and where the record stays, and that other links are kept
- **AND** an event is named as in its list row and the person timeline: a built-in name or an imported relative's death follows the interface language and an authored name stays as typed
- **AND** confirming removes only that link and refreshes the list it came from, and Cancel, Close or Escape leave both records unchanged

#### Scenario: Remove a person's main photo link
- **WHEN** the photo being unlinked or untagged is the person's main photo
- **THEN** the box also says that the main photo will be cleared

#### Scenario: Remove a canvas link
- **WHEN** a user removes a canvas card's Family Tree link, makes a linked place or sticky canvas-only, or unlinks a person in Sync
- **THEN** the same layout asks first, the canvas object is kept, and Sync applies the removal only when its changes are applied

#### Scenario: Long names and nested dialogs
- **WHEN** a record's name is long or the confirmation opens over a picker or the photo tagging dialog
- **THEN** the name wraps inside the dialog, and closing the confirmation returns to the dialog underneath with its state kept

### Requirement: Shared media viewer

Albums photos and Archive images SHALL open in one shared viewer. It SHALL browse the list the module shows, pan by default, tag people only on request, create a person beside the image and offer to link a new or unlinked person to the family at once.

#### Scenario: Browse the current list
- **WHEN** a user opens a photo in Albums or a viewable image in Archive
- **THEN** the viewer shows it with previous and next, a position counter and a filmstrip over the photos or images the module shows now, in its order and with its filters
- **AND** the arrow keys move between them, and moving is disabled while a person is being created or linked

#### Scenario: Pan and zoom
- **WHEN** the user drags the image without Tag person on
- **THEN** the image moves and no area or tag changes; the wheel, pinch and zoom buttons zoom, and Fit and Fit width reset the view

#### Scenario: Tag a person
- **WHEN** the user chooses Tag person and draws a box or clicks a face, or chooses Tag person in the People tab
- **THEN** the side panel asks who it is with a search field and an icon Create new person button on one row above the ranked people
- **AND** choosing a person tags them on the image with the drawn area, if any

#### Scenario: Mark a person's area
- **WHEN** the user tags a person without drawing first, selects a tagged person in the list or on the image, or chooses Mark area or Edit area
- **THEN** that person is selected and the image marks their area: drawing sets it, dragging the box moves it and its corner resizes it, and a click on another person's area switches to them
- **AND** Done, Pan, Escape or selecting the same person again ends marking and leaves the image to pan
- **AND** beside the marked area a ✓ keeps it and ends marking, and a ✕ puts back the area the person had before marking began, leaving them tagged, and returns to Pan

#### Scenario: Create a person while seeing the image
- **WHEN** the user chooses Create new person
- **THEN** the side panel shows the shared Add person fields and possible matches while the image stays visible, with the search words as the first name and last name
- **AND** Create and tag creates the person, tags them in the drawn area and opens the link step; choosing a possible match tags that person instead

#### Scenario: Link a new or unlinked person
- **WHEN** a person was just created, or the user chooses Link to a relative for a tagged person with no relationships
- **THEN** the panel says the person is not connected yet and asks "{person} is the [relationship] of [person]", with a relationship dropdown, people on the image first and a search for others
- **AND** the Connect relative choices and rules apply, the button names the relationship, and Skip leaves the person tagged with a Not linked badge

#### Scenario: Tagged people
- **WHEN** the People tab lists the tagged people
- **THEN** they are grouped by Marked area and No area, a person with no relationships shows Not linked, and each row's more actions menu offers marking or editing the area, clearing it, the profile photo (Albums only), linking, opening the profile and removing the tag through the shared Remove link confirmation
- **AND** the tab shows no count and no selected-person preview

#### Scenario: Description and transcript
- **WHEN** the user opens the second tab
- **THEN** Albums edits the photo's description and Archive edits the file's transcript, with Copy
- **AND** the text saves itself shortly after typing stops, and at once when the image, the tab or the window changes
- **AND** closing the viewer with unsaved new person fields asks before discarding them

#### Scenario: Step actions and layout
- **WHEN** the viewer changes tab or step
- **THEN** the side panel keeps one width on wide screens and the footer shows the step's own actions: Cancel tagging, Cancel creation with Create and tag, or Skip with the link action, and Done otherwise
- **AND** Done closes the viewer

#### Scenario: Tag from the Archive Image view
- **WHEN** the user chooses Tag person in the Archive Image view on a wide screen
- **THEN** the viewer opens over the image and inspector space at the same zoom and position, without hiding the image while its own copy loads
- **AND** closing it refreshes the inspector and marked areas without redrawing the image

#### Scenario: Transcript in Archive image details
- **WHEN** the user selects an Archive image file
- **THEN** its Details show the transcript, or No transcript, under Description, and Edit file edits it with the name, date and description
- **AND** a transcript saved in either place shows in the other; files that are not images have no transcript
