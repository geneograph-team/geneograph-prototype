# Shared scene presentation

## Purpose

Define the shared presentation boundary for Family Tree and Geneograph without requiring a common drawing backend or moving domain layout and editing into the renderer.

## Requirements

### Requirement: Shared scene presentation with independent consumers

Family Tree and Geneograph SHALL share presentation primitives while retaining independent module runtimes, camera input, domain interactions, layout and editing ownership. Presentation SHALL consume prepared geometry independently of ELK; the drawing backend SHALL NOT own the canonical graph, solver or editor history.

#### Scenario: An adapter presents a viewport

- **WHEN** an adapter publishes scene entries or changes the camera
- **THEN** visibility SHALL use stable presentation keys, world bounds and conservative connector segment bounds, including crossing segments whose endpoints are outside the viewport
- **AND** indexed and scan queries SHALL preserve equivalent visible content and stable layer order without duplicate keys
- **AND** a focused or otherwise pinned item SHALL remain available to the owning adapter even outside the ordinary viewport query
- **AND** small-scene scans and grid queries SHALL use the same presentation records; oversized bounds and queries SHALL retain an exact-intersection fallback

#### Scenario: An older frame arrives

- **WHEN** a scene or zoom frame is superseded, the module exits or its runtime is replaced
- **THEN** the owning adapter SHALL cancel obsolete work and prevent stale callbacks from presenting or modifying a successor runtime
- **AND** the mounted scene SHALL release its listeners, frame work and live presentation resources on disposal
- **AND** compatible retained resources SHALL have explicit ownership, compatibility checks and bounded retention policies

### Requirement: Family Tree retained presentation and compatible layout reuse

Family Tree SHALL retain its D3 camera, keyed DOM/SVG/CSS presentation, the seven semantic detail stages defined in the [Family Tree specification](../family-tree/spec.md#requirement-progressive-detail) and existing occurrence, focus, routing and portrait behavior. Camera movement SHALL NOT invoke an ELK solve. Completed compatible ELK geometry SHALL be reusable across same-project module navigation without retaining the mounted Tree.

#### Scenario: Return to a compatible Tree view

- **WHEN** the user returns to the same project with compatible layout inputs
- **THEN** Tree SHALL derive the current projection and present fresh content using the compatible completed geometry with zero solver passes
- **AND** the existing LRU SHALL retain at most eight completed entries and evict older entries above a cumulative 12,000 model-person-node threshold, retaining at least the newest entry
- **AND** active requests, DOM, frame work and portrait leases SHALL be disposed on departure independently of completed geometry

#### Scenario: Project or layout identity changes

- **WHEN** relevant layout inputs become incompatible or project ownership is disposed or replaced
- **THEN** Tree SHALL NOT reuse incompatible geometry and stale requests SHALL NOT populate the successor cache
- **AND** project close, switch, replacement, import staging and rollback SHALL clear obsolete geometry
- **AND** a valid newly imported project's initial pending layout SHALL be permitted to adopt its committed project generation

### Requirement: Geneograph presentation with native editing and accelerated drawing

Geneograph SHALL retain native scroll, cursor-anchored zoom, board-owned geometry and interactions, enforcing the locally pinned PixiJS WebGL2 backend as the unified interactive viewport scene pipeline (without silent WebGPU or Canvas2D fallback) with transient native DOM/SVG overlays for active/pinned controls, keyboard access, inline editing, crop, and status banners.

#### Scenario: A board scene changes representation while zooming or editing

- **WHEN** the board zooms, pans across canvas bounds, changes semantic detail, or hydrates retained content
- **THEN** wheel and button zoom SHALL publish the active camera to DOM/SVG, grid, visibility, and PixiJS in the same frame while retaining the last settled native scroll extent
- **AND** canvas edge expansion SHALL grow transient bounds during native pan or scroll and when anchored zoom settles, within `±GENEO_WORLD_LIMIT`, without mutating board records or undo history
- **AND** the adapter SHALL admit visible demand without mounting passive offscreen DOM/SVG card or connector overscan
- **AND** it SHALL present compatible current geometry without duplicate base representations or gaps, preserving supported ordering and pinned native editing, focus and drag controls
- **AND** active inline editors, formatted rich content awaiting initial raster readiness, crop controls, pinned selection/drag handles, and `.geneo-scene-keyboard-proxy` SHALL remain native overlays while plain text blocks, failed rich-text fallbacks, and unavailable-image placeholders render inside Pixi without permanent passive HTML fallback; when the unscaled `.geneo-board-space` PixiJS canvas is active, panel backgrounds/borders SHALL render in a PixiJS `panelsLayer` beneath `edgesLayer` and `cardsLayer` with DOM panels switched to transparent underlay fills (keeping title pills, selection shadows, handles, and CSS fallback intact)
- **AND** PixiJS drawing SHALL be driven by the owning scene pass, not an independent continuous animation loop; resident objects SHALL retain compatible Pixi views through semantic detail changes without passive HTML card mounts

#### Scenario: Publish an anchored zoom with native scrolling

- **WHEN** button or wheel zoom settles, including growth at an edge
- **THEN** final board-space dimensions, background pattern and stage scale SHALL be published together before assigning both scroll axes; grid paint changes SHALL NOT require inherited camera custom properties
- **AND** actual browser scroll positions after assignment SHALL determine the same-frame viewport publication and saved center, preserving native rounding and clamping
- **AND** an active pan SHALL rebase to the actual scroll position and latest pan pointer coordinates before the next pointer movement
- **AND** Detailed diagnostics SHALL record bounded numeric camera samples and attribute synchronous settlement separately from gesture frame gaps

#### Scenario: A user extends a board selection

- **WHEN** a user Ctrl/Meta-clicks a board object, connector or family bus in Select or temporary Select from Pan
- **THEN** the target SHALL toggle membership without discarding the other selected objects or connectors; a modified marquee SHALL union its current hits with the selection at gesture start
- **AND** a modified empty-canvas click SHALL preserve selection, and cancelling a marquee SHALL restore its initial selection
- **AND** the temporary tool SHALL be resolved before native or accelerated hit dispatch, return to Pan when released, and modified selection SHALL NOT begin object, crop or connector-route editing

#### Scenario: A user selects connection lines

- **WHEN** one or more connection lines are selected, including a line whose native controls are mounted
- **THEN** every selected line SHALL show a green outline under the line while the line keeps its own color
- **AND** when 300 or more objects and lines are selected, the lines SHALL get no outline of their own; one green frame around the whole selection SHALL show it, and selected objects keep their own frames
- **AND** selecting one child's branch SHALL outline only that branch, while selecting the shared family line SHALL outline it together with all of its branches
- **AND** pointing at a line with a mouse or pen SHALL show a pointer cursor and a lighter outline of exactly the lines a click would select, without mounting native controls; dragging and touch SHALL show no such preview

#### Scenario: A user opens the context menu on a selected item

- **WHEN** a user opens the context menu on a board object, connector or family bus that is already fully part of the selection
- **THEN** the whole selection SHALL be kept and the actions SHALL apply to every eligible selected item, with connector-only selections offering no object-only actions
- **AND** opening it on any other item SHALL first select that item alone

#### Scenario: A user selects with the keyboard

- **WHEN** a user presses Ctrl/Cmd+A in the board editor outside a text field or dialog, on any keyboard layout
- **THEN** every visible, unlocked object and every visible connector between unlocked objects SHALL be selected by the marquee rules, without a history entry
- **AND** Escape SHALL clear an ordinary selection only when nothing else is open or in progress to cancel
- **AND** Shift+F10 or the menu key SHALL open the board context menu for the selection even when its card does not hold focus, leaving the native menu elsewhere

#### Scenario: A user reaches the board tools with the keyboard

- **WHEN** a user tabs into the board editor past the module navigation
- **THEN** the first stop SHALL offer to skip the board items list and move focus to the toolbar, which SHALL stay one tab stop with Left, Right, Home and End between its visible, enabled tools
- **AND** focus SHALL stay on a visible tool after a menu choice, a dialog or a width change, and arrow keys pressed there SHALL NOT move selected objects

#### Scenario: A user nudges a selection

- **WHEN** a user presses an arrow key with a movable selection
- **THEN** it SHALL move one grid cell, or five with Shift, while snapping is on, and 1 or 10 pixels while it is off

#### Scenario: A user exports a board image

- **WHEN** a user exports a board as a picture
- **THEN** it SHALL use the Export canvas dialog of [One dialog exports a canvas](#requirement-one-dialog-exports-a-canvas)

### Requirement: Geneograph retains compatible board media across remounts

Compatible retained GPU media textures, portrait leases/thumbnail caches, and ready rich-text layouts SHALL survive same-board scene remounts (such as Undo/Redo) while releasing cleanly on board switch or disposal.

#### Scenario: Media changes or a same-board scene is remounted

- **WHEN** a portrait, board image or rich-text resource changes or Undo/Redo remounts the same board
- **THEN** compatible ready textures, derivative leases and rich-text layouts SHALL remain available without unnecessary re-preparation
- **AND** image and portrait compatibility SHALL include resolved source identity, source revision, intrinsic dimensions, complete normalized crop or resolved region geometry, and relevant aspect/tier; removed sources SHALL clear obsolete textures and failed images SHALL present an in-canvas unavailable state
- **AND** pending work SHALL publish readiness and request frames only through its compatible live scene owner; replacement, deletion, board switch and disposal SHALL invalidate obsolete work and release unclaimed resources

#### Scenario: The board scene is disposed

- **WHEN** the board scene is replaced or the editor exits
- **THEN** the scene adapter SHALL cancel obsolete visibility and zoom work, detach listeners and release active card views
- **AND** the persistent accelerated backend SHALL hide its canvas and reuse only compatible presentation resources, with explicit teardown available
- **AND** the retained backend SHALL NOT become an independent canonical model or solver

### Requirement: Geneograph has one accelerated interactive viewport pipeline

The retired legacy interactive HTML/SVG viewport renderer and temporary Canvas2D viewport painter SHALL NOT run as interactive viewport pipelines. Canvas used for hit testing, media or PNG export is outside that retirement.

#### Scenario: Accelerated rendering is unavailable

- **WHEN** PixiJS WebGL2 is unavailable, blocked, fails initialization, resolves a non-WebGL2 backend, throws during frame rendering, or loses its WebGL context
- **THEN** the board SHALL enforce WebGL2-only initialization and display localized graphics availability status feedback without silently switching to WebGPU/Canvas2D or mounting legacy passive full-viewport HTML/SVG fallback cards or connectors
- **AND** localized unavailable/interrupted graphics status SHALL be visible in the non-scrolling viewport, announced politely and removed on recovery; the project shell and other modules SHALL remain usable
- **AND** the backend SHALL support context recovery and request presentation through the live scene owner
- **AND** the board SHALL preserve pinned active controls, editing actions, project data, and whole-board visual export independently of the accelerated viewport

#### Scenario: Drag many objects at once

- **WHEN** a user drags a selection on a canvas with many cards and lines
- **THEN** cards whose content and size are unchanged SHALL be repositioned without being redrawn, and their lines SHALL follow in the same step
- **AND** the canvas after the drag SHALL match a full redraw of the same canvas

### Requirement: Geneograph semantic zoom follows projected object size

Geneograph SHALL adapt interactive detail to each object's projected dimensions with stable hysteresis, independently of camera gestures and renderer ownership. Semantic zoom SHALL be a persisted per-board appearance preference, enabled by default for existing and new boards. Disabling it SHALL retain full authored detail at every scale. Export and print SHALL always use full authored detail.

#### Scenario: Zoom or settle across person-card detail levels

- **WHEN** a board zooms with Semantic zoom enabled
- **THEN** person cards SHALL progress through Full, Short, Compact, Identity, Thumbnail, Label and Marker based on projected size, preserving authored card layout through Thumbnail and unifying overview presentation at Label/Marker
- **AND** the current thresholds for projected size `min(width, height × 2) × scale` are 24, 42, 64, 86, 122 and 176 CSS pixels for entering Label through Full from an unclassified state; subsequent upward/downward transitions use 110%/90% hysteresis
- **AND** enabled available portraits SHALL remain visible through Thumbnail; same-stage camera movement or settlement SHALL preserve semantic content and compatible ready resources without renderer handoff, flashes or passive HTML admission
- **AND** semantic detail SHALL NOT change stored genealogy, authored appearance, card geometry or essential selected-object interaction controls

#### Scenario: Simplify other board objects

- **WHEN** projected non-person objects become too small for readable detail
- **THEN** apply object-specific detail to text, sticky notes, shapes, panels, images and connector labels while preserving geometry and supported editing; drawings SHALL retain full detail
- **AND** fill-less image markers SHALL show a theme-aware neutral fill, distinct outline and mountain mark where geometry allows, with readable contrast in both themes; switching theme SHALL refresh these placeholders, and readable detail SHALL restore authored image appearance
- **AND** avoid density-driven content loss in disabled mode; resource/admission optimizations SHALL NOT substitute a legacy interactive renderer
- **AND** below 15% zoom, lines SHALL be drawn solid and without arrowheads, where a dash or arrowhead of a usual line is about a pixel; at 15% and above lines keep their authored style

#### Scenario: Change the Semantic zoom preference

- **WHEN** the user changes Semantic zoom in Canvas appearance
- **THEN** persist the preference with the board and preserve camera, selection and authored content; disabling SHALL show full authored detail regardless of density
- **AND** provide the localized performance warning that disabling may reduce performance, especially on large boards
- **AND** print and export SHALL remain full-detail independent of the preference or interactive scale

### Requirement: Relationship-aware placement and bulk arrangement

Geneograph SHALL use shared ELK placement for approved relationship-aware admission and bulk arrangement commands without partial mutations.

#### Scenario: Place or arrange board objects

- **WHEN** a user adds people to a board, distributes selected roots on a grid or organizes selected relatives
- **THEN** the following rules apply:

    Geneograph SHALL reuse the shared local ELK Layered execution service (#534) with board-specific relationship adapters and rectangle packing for explicit placement commands while preserving existing coordinates, locks, project isolation, and single-step Undo/redo history:

    - **Add to canvas:** When adding people from People/Family Tree, create only missing cards, preserve recorded partner, parent-child, and parentless sibling relationships among newly added and unambiguously represented existing relatives (without duplicating cards/edges, conflating sibling families, or inventing parents/marriage events; a parent added without the other parent gets one board family per recorded family, so half-siblings are never drawn as full siblings), group same-generation partners together top-down via ELK Layered with rows read as generations (each parent sits just above its nearest child, so a short line of ancestors does not rise to the top row), order each couple husband then wife as the Family Tree does, place each component related to a card already on the board beside that card (parents above, children below, partners and siblings on its row) in the nearest clear space without moving existing cards, pack the other components outside a conservative enclosing rectangle of existing board objects (including hidden items, panels, drawings, and manual waypoints) on any feasible side within `±GENEO_WORLD_LIMIT` without clamping invalid intersections, validate final snapped placement, and commit new boards/records/history atomically after layout succeeds (leaving zero stale board/activity/history side effects on failure or cancellation). Automatic internal connectors normalize ports after placement and route around unrelated non-panel cards where feasible on shared canvas/SVG/export geometry without persisting manual waypoints. An automatic shared child bus is used only when its trunk, rail and branches can share a clear route; otherwise individual automatic routes are used. Authored rails remain authoritative. Automatic child rails of different families, shared or single, take separate heights where they overlap horizontally. A connector that ends on the same card port as a higher-ranked connector (family partner and child, then sibling, then other connectors; board order breaks ties) stops where it meets that line, including a manually routed one, so one line enters the card.
    - **Bulk Arrange:** Retain the six Align commands and replace horizontal/vertical distribution with **Distribute grid** (near-square packing of movable selected root objects/panels/groups within `±GENEO_WORLD_LIMIT` and selection bounds) and **Organize** (enabled when >=2 movable selected person cards share a supported existing board family relationship, arranging connected person cards top-down via ELK Layered, packing isolated selected person cards beside them, validating finite world bounds before commit, resetting manual routing and normalizing ports only on internal connections between reorganized cards).
    - **Duplicate person cards:** Before placement, Add to canvas and Organize cut each reconnection longer than a first-cousin marriage at its most distant family, where the two lines meet, as the Family Tree does: that family's parents get linked duplicate cards and their own board family above one of its children, without ancestors of their own, so every card stays connected. A family that would put partners on different generations gives one partner a linked duplicate card. A person whose partner's line would pull them more than one row below their parents gets a duplicate among their siblings under the parents, and the original stays beside the partner. A duplicate references the same board person and takes over that person's connectors for that family only; the person's ancestry stays with the original card. Organize does not create a duplicate for a family that is already drawn locally. Every card of a person with several cards on the board shows a `×N` count, as the Family Tree's repeated-person badge does, on canvas, PNG and SVG export and in its accessible name. The count grows with the semantic level as in the Family Tree (16, 24, 36, 44 and 56 units from Full to Thumbnail, in the top corner, with name lines beside it kept clear of it), sits beside the name on a Label card and in the middle of a Marker. Family connectors resolve to the cards joined by the family's partner line, falling back to each partner's first card; relatives added later connect to a person's first card.

#### Scenario: Add multiple people and bulk-organize selected cards

- **WHEN** a user adds multiple related people to a populated board or runs Distribute grid / Organize on a multi-selection
- **THEN** Add to canvas places the non-overlapping family cluster with preserved connectors beside related cards already on the board, or otherwise outside existing content bounds, in one Undo operation (including any duplicate cards), Distribute grid packs selected movable units compactly without breaking groups, and Organize arranges only connected/selected movable person cards without disturbing unselected, non-person, or locked objects.

### Requirement: Geneograph Chart shares Family Tree card detail

Geneograph Chart SHALL select semantic detail using the same projected width and height rules as Family Tree.

#### Scenario: Compare two cards at the same projected size

- **WHEN** a Geneograph Chart card and a Family Tree card have the same projected dimensions
- **THEN** they SHALL select the same detail stage and the same label-initial mode.

#### Scenario: Present a Chart identity block

- **WHEN** a Chart card is rendered, hovered, selected, resized, printed or exported
- **THEN** its full-detail identity uses the Family Tree's default 18/600 name, 16/500 maiden and 16/450 date typography, shared date composition and whole-word line fitting; the complete identity block and portrait share the card's vertical center at every stage; no action footer shifts or limits the content. Text uses the entire available width when controls are hidden or do not intersect it. Chart's default photo is 112 units rather than Tree's 96.
- **AND** Short/Compact use qualified compact dates, Identity preserves the surname where it fits, Thumbnail emphasizes the given name and initials, Label uses readable names or initials, and Marker has no text. Bounded quantized inverse-zoom compensation retains legibility without changing stored geometry.
- **AND** Chart edit/add-relative targets and icons use Full 36/22, Short 42/22, Compact 40/24 and Identity 40/24 units, hidden below projected 120 × 48. Pointer hover on an unselected card does not reveal actions or mount an overlay. Actions remain available on selected-card hover, keyboard focus and touch selection. All actions SHALL remain inside the card as overlays, at the right side for left-aligned or absent portraits and the left side for right-aligned visible portraits. No footer. When visible actions intersect an individual text row, reserve horizontal clearance only on that row and apply the shared whole-word fitting rules. Rows above the action area keep their full width and original alignment; fitting a surname or date SHALL NOT shorten or push an unaffected first-name row. The identity block and portrait remain vertically centered; hover may change wrapping, not card geometry or portrait position. Selected-object ports, resize and inspector actions remain available. Native overlays and full-detail exports use the current Chart presentation; compatible ready portraits are resized in place rather than destroyed on semantic transitions.

- **AND** The link indicator of [Link indicators on the canvas](#requirement-link-indicators-on-the-canvas) SHALL remain visible on Pixi-owned person cards, including selected cards. Hiding it removes it; semantic reduction does not discard it.

### Requirement: Add project items to canvas

People, Family Tree, Albums, Places and Archive SHALL add selected items to an existing or new board through one board chooser and one transfer. Only missing items SHALL be added, beside existing content without moving it, in one Undo step; items already on the board SHALL be skipped and selected. Failure, cancellation or a stale board or source SHALL change nothing.

#### Scenario: Add photos from Albums
- **WHEN** a user chooses Add to canvas for one or more Albums photos from the photo menu, the inspector menu or the selection toolbar
- **THEN** the chooser shows how many photos each board would add and how many are already on it
- **AND** each missing photo becomes an image node referencing the project photo, placed in a grid of at most four columns beside existing content
- **AND** the board opens with the added and already-present photo nodes selected

#### Scenario: Add a place from Places
- **WHEN** a user chooses Add to canvas from a place's menu in the list or the inspector
- **THEN** the place becomes an automatically sized place node referencing the project place, and Open in Places returns to it

#### Scenario: Add Archive images
- **WHEN** a user chooses Add to canvas for an Archive image from its menu or the inspector, or for a selection
- **THEN** each image becomes an image node with an `archive` reference, and Open in Archive returns to the file
- **AND** files that are not images are not added, and a mixed selection says how many items were skipped
- **AND** .ggboard export embeds the image, and deleting the Archive file first turns its board nodes into board-local images, or deletes nothing when the image is unavailable

#### Scenario: Every selected item is already on the board
- **WHEN** all selected items are already on the chosen board
- **THEN** the action opens the board and selects those nodes without adding nodes or history

#### Scenario: Add to canvas cannot complete
- **WHEN** an item is deleted, the board changes while placement runs, or no clear space exists
- **THEN** no board, node or history step is added

### Requirement: Notes on boards

A sticky SHALL be able to link to a project note of the same project. The sticky SHALL keep its own text, formatting and title (its object name), which start equal to the note's body and title. Neither record SHALL change the other except through a reviewed sync. The checklist, collections, links and other note data SHALL stay in Notes. Removing the link, deleting the note or exporting the board SHALL leave a board-only sticky with the sticky's own text.

#### Scenario: Add notes from Notes
- **WHEN** a user chooses Add to canvas for one or more notes from the note menu or the Notes bulk toolbar
- **THEN** the shared board chooser and transfer add each missing note as a linked sticky of the default sticky size in a grid beside existing content, in one Undo step
- **AND** notes already on the board are skipped and selected, and archived notes can be added and stay visible

#### Scenario: Add an existing note from the board
- **WHEN** a user chooses Existing note… in the board toolbar's Note menu and saves the note picker
- **THEN** each newly checked note is added as a linked sticky in a grid around the viewport centre, in one Undo step, and the new stickies are selected
- **AND** notes already on the board are shown as already added, are not part of the selection and cannot be unchecked there, and a board or note that is no longer available changes nothing

#### Scenario: Edit a linked sticky or its note
- **WHEN** a user edits or renames a linked sticky, or edits its note in Notes
- **THEN** only that record changes, and other stickies linked to the note stay as they are
- **AND** the inspector shows Differs from Notes while the title or the formatted content differs, and a linked sticky's title cannot be cleared

#### Scenario: Sync with Notes
- **WHEN** a user opens Sync from the inspector row or the context menu of a sticky that differs
- **THEN** the shared Sync dialog opens on the sticky and lists the title and the content that differ, with their formatting, the joined arrows between canvas and Notes, and no direction chosen
- **AND** paragraphs line up across the panes in one scroll, a paragraph that differs is tinted on both sides with its differing words highlighted, a paragraph on only one side leaves a gap on the other, and longer stretches of unchanged paragraphs fold into a line that shows them
- **AND** applying copies each chosen field in its direction and leaves other fields and note data unchanged, Cancel changes nothing, and a review that is out of date asks for a refresh instead of applying
- **AND** one board Undo step restores both records while the note still has the content the sync left, otherwise the step is skipped

#### Scenario: Open or unlink a linked sticky
- **WHEN** a user chooses Open in Notes from a linked sticky's context menu or its Note link in the inspector
- **THEN** the note opens in Notes
- **AND** Make board-only asks for confirmation, then removes the link and keeps the sticky's text and title in one Undo step

#### Scenario: Save a sticky as a note
- **WHEN** a user chooses Save as note for a board-only sticky with content from its context menu or the Note link in its inspector and confirms an optional title, suggested from the sticky's own name or the start of its first line, and an optional collection of the project
- **THEN** a note is created in Notes with that title, or none, and all of the sticky content, and the sticky links to it with the same title and content in one board Undo step
- **AND** empty stickies and linked stickies do not offer the action, a missing sticky or collection creates nothing, and Undo unlinks the sticky but leaves the note in Notes
- **AND** from the Sync dialog the action, like linking a place card, opens over Sync, which returns with every choice kept and the sticky shown as linked

#### Scenario: Delete a linked note
- **WHEN** a user deletes a note that stickies link to
- **THEN** those stickies become board-only with their own text, and the delete confirmation says how many boards keep a copy

#### Scenario: Board files and validation
- **WHEN** a board with a linked sticky is exported as `.ggboard`
- **THEN** the file holds a board-only sticky with the sticky's own text and title, and importing a file never links to a note
- **AND** project validation rejects a `noteRef` on a node other than a sticky or to a missing or other-project note

### Requirement: One dialog exports a canvas

Every canvas export entry point SHALL open one Export canvas dialog that offers the editable `.ggboard` file, PNG, SVG and PDF, in that order, as a labelled single choice with a non-color selection indicator and a format-specific export action. It SHALL open on the last exported format, or PNG when there is none.

#### Scenario: A user previews and exports a format

- **WHEN** a user chooses a format
- **THEN** the dialog SHALL prepare that file, show it (a picture for PNG and SVG, the pages on paper for PDF, a picture of the canvas for the editable file, whose contents the settings panel lists) with its file size and, for images, its locale-formatted pixel dimensions, and Export SHALL download that same file
- **AND** the preview SHALL fill the dialog's height beside a settings panel holding the format, then Pages (PDF only), Background, Frame and Title; the format SHALL be chosen from a dropdown that shows each format as its long card, and the editable file shows no other setting; every dropdown SHALL share the select field's look, and the file's facts SHALL stay in view below the settings
- **AND** while the next file is prepared the last picture and its facts of the same format SHALL stay, dimmed, a file already prepared SHALL show at once, and a control SHALL redraw only when what it shows changes
- **AND** the preview SHALL zoom with buttons, Fit, 100%, the wheel, pinch and the keyboard, and move by dragging, starting at Fit for each format and keeping the zoom and place when a setting changes; 100% SHALL be the real size, image pixels for PNG and SVG and the page at 96 dpi for PDF, and PNG and SVG SHALL show the file itself when zoomed past the preview's detail
- **AND** PNG SHALL choose a safe bounded resolution automatically and recommend SVG when a large canvas requires significant downscaling
- **AND** SVG SHALL keep standalone vector geometry and text, including formatted notes, with each raster photo embedded once
- **AND** PNG, SVG and PDF SHALL draw text in Inter, and SVG SHALL embed the characters it uses
- **AND** PNG, SVG and PDF SHALL draw item shadows as the canvas does, and empty notes without the editing hint
- **AND** an option, off by default, SHALL add the canvas's background pattern to PNG, SVG and PDF in its canvas position
- **AND** a Background choice SHALL draw PNG, SVG and PDF on the canvas color as it shows on screen (the default), on white, or for PNG and SVG on nothing; PDF SHALL use the canvas color for a transparent choice, which stays chosen for PNG and SVG, and the choice SHALL be kept until reload without changing the canvas or its items
- **AND** every PNG, SVG and PDF SHALL carry the GeneoGraph badge in a strip under the canvas at its bottom right: the logo beside "GeneoGraph" and "geneograph.com", untranslated, with no plate, in dark text on light paper, light text on dark paper and green on a transparent background, sized from the export scale

#### Scenario: A user frames and titles an export

- **WHEN** a user chooses a frame or adds a title for PNG, SVG or PDF
- **THEN** the frame SHALL be chosen from a dropdown that shows the chosen frame's corner and name, and opens to tiles of every frame's corner on the export's background: None by default, or a thin line, double line, corner marks, or a black, gold, silver, oak or walnut moulding drawn as rounded, flat and bevelled vector bands lit from the top left with mitred corners, about 1.2% of the picture's longer side and at least 12 pixels
- **AND** the title SHALL be off by default; turned on, it SHALL show the canvas name centred above the canvas, with an editable title, an optional description and left, center or right alignment, kept per canvas until reload
- **AND** the frame and title SHALL sit around the canvas and badge without covering an item, and a long title SHALL widen the picture
- **AND** a transparent export SHALL keep its frame while the canvas area stays transparent, and a split PDF SHALL print each page's piece of the frame

#### Scenario: Export is cancelled, fails or becomes outdated

- **WHEN** the dialog closes or the format changes while a file is prepared
- **THEN** no file SHALL be downloaded for the abandoned work, and only one file SHALL be prepared at a time
- **AND** a PDF being prepared SHALL stop at its next step once the dialog closes or another format is chosen, while a change of page options SHALL keep the drawing made for the canvas, so it is not made again
- **AND** a failure SHALL show its reason with a retry while the other formats stay available
- **AND** a file prepared before the canvas changed SHALL NOT be downloaded

#### Scenario: A canvas has no visible objects

- **WHEN** a user exports an empty canvas
- **THEN** PNG, PDF and SVG SHALL explain that there is nothing to show, and the editable file SHALL remain available

### Requirement: A canvas exports to a vector PDF

PDF export SHALL draw the whole visible canvas, including formatted notes, as vector shapes and selectable text with embedded fonts and photos, and links in notes SHALL stay clickable. It SHALL offer Canvas size, Fit to one page and Split into pages, with A4, A3, A2, A1, A0, Letter, Legal and Tabloid in automatic, portrait or landscape orientation for the last two. The PDF libraries SHALL load only when a PDF is prepared.

#### Scenario: A user splits a canvas into pages

- **WHEN** a user chooses Split into pages
- **THEN** the canvas SHALL be spread over pages at a readable scale without cropping, neighbouring pages SHALL NOT repeat any part of it, and each page SHALL show a subtle dashed cut line across the sheet along each printed edge that meets a neighbour, so cut pages join edge to edge into the whole canvas; pages SHALL carry no row, column or page labels
- **AND** the preview SHALL show every page
- **AND** in every page mode the chosen background SHALL cover each whole sheet, margins included, and the cut lines SHALL stay visible on it

#### Scenario: A PDF cannot keep everything as it is on the canvas

- **WHEN** one page would print text too small to read, the canvas exceeds the largest PDF page, or text uses characters the PDF font lacks
- **THEN** the dialog SHALL say so: respectively suggesting Split into pages, stating the reduced scale, or stating that this text is placed as a picture
- **AND** a canvas larger than the largest PDF page SHALL still be drawn whole, as vectors, in every page mode, without warnings from the PDF writer

### Requirement: Add several places at once

The canvas Add place picker SHALL take several choices with checkboxes, like Existing note: project places, map results and a typed canvas-only name, kept selected across searches, with the selected count and names in the footer and an Add N places action. Adding SHALL make one card per choice in one Undo step, laid out around the view, and select them; Cancel adds nothing and removes no place.

#### Scenario: Pick places across searches

- **WHEN** a user checks two project places, searches again, checks a third and adds them
- **THEN** three place cards appear and one Undo removes them all

#### Scenario: A place already on the canvas

- **WHEN** the picker lists a project place already on the canvas, or a map result resolves to a picked or present project place
- **THEN** the project place SHALL show as already added and cannot be picked again, and the map result adds no second card

#### Scenario: Change one card's place

- **WHEN** a user changes or links the place of one card
- **THEN** the picker SHALL keep a single choice with radio buttons

### Requirement: Places on the canvas keep their own details

A place card SHALL keep its own name, alternative names, point and approximate radius, whether canvas-only or linked to a project place. A link SHALL NOT copy data in either direction; only a sync the user reviewed and applied SHALL change the other record.

#### Scenario: Edit a place on the canvas
- **WHEN** a user saves Edit place for a canvas-only or linked card with a valid name and location
- **THEN** only the card changes, in one Undo step, and a linked place in Places is not changed
- **AND** an empty name, an invalid point, or an approximate area without a point or a valid radius is refused with a message at the field

#### Scenario: Exact point or approximate area
- **WHEN** a user opens Edit place on the canvas
- **THEN** the location offers the same Exact point and Approximate area choice as the Places editor, with the radius field in kilometres shown only for an approximate area
- **AND** a card with a radius opens as an approximate area, and saving an exact point stores no radius

#### Scenario: A linked card differs from its place
- **WHEN** the card or the place is edited so that their details differ
- **THEN** neither record is overwritten, the inspector of the card offers to review the differences

#### Scenario: Sync with review
- **WHEN** a user opens Sync for the card, picks a direction for one or more differing fields in the shared Sync dialog and applies it
- **THEN** exactly those fields are copied in the chosen directions, other place data is kept, and one Undo step restores both records
- **AND** no direction is preselected, Cancel changes nothing, a review opened before either record changed asks for a refresh instead of applying, and Undo or Redo is skipped when the place changed in Places since

#### Scenario: Link, change or remove the link
- **WHEN** a canvas-only card or a card with differences is linked to a place
- **THEN** the card keeps its details and shows the differences, while a card without its own edits takes the details of the new place
- **AND** Make canvas-only keeps the card's details, and deleting the card does not delete the place

#### Scenario: The linked place is merged or deleted
- **WHEN** the linked place is merged into another place or deleted in Places
- **THEN** the card keeps its details and links to the kept place, or becomes canvas-only

#### Scenario: Board files
- **WHEN** a canvas is exported as `.ggboard` and imported
- **THEN** each place card keeps its details, and its link only where the project place still has the same short name
- **AND** a file saved without card details takes them from the linked place, or keeps the saved name on a canvas-only card
- **AND** a birth, death or family event place is saved with its name as text, and an import keeps its link only to a Place of the open project

#### Scenario: Board file the project cannot use
- **WHEN** an imported `.ggboard` file would fail the project's own validation, such as an unsupported parentage type or a parent cycle
- **THEN** nothing is imported and the file error is shown

### Requirement: One status row for linked people, places and notes

The inspector SHALL show how a canvas person, place or note stands against its project record with one compact row: an icon, a title, a short hint and a chevron that opens the next step. Its tones SHALL be normal, divergent, unavailable and unlinked. The rows keep the existing actions and never sync on their own.

#### Scenario: A canvas-only place

- **WHEN** a canvas-only place is selected
- **THEN** below its details a Canvas only row opens Link to a place

#### Scenario: Tones of the status row

- **WHEN** a canvas person, place or note is selected
- **THEN** the row is normal when it is linked and nothing is known to differ; Sync with Family Tree stays available for a linked person, since it also reviews relationships
- **AND** it is divergent, with an amber icon, for a place or note that differs from its record
- **AND** it is unavailable, an amber row with Repair Family Tree link below it, for a person whose tree person is gone
- **AND** it is unlinked, with a muted icon, on a canvas-only person, place or sticky, opening Link to Family Tree, Link to a place or Save as note

### Requirement: Copied people keep what their cards showed

Copying or duplicating person cards SHALL create canvas-only people that keep the names, free-text places and portrait the original cards showed, including translated sample names and a portrait that came from a linked Family Tree person. The copies SHALL keep their own edits, appearance and board photos, SHALL NOT link to the Tree people, and SHALL leave the originals unchanged.

#### Scenario: Copy a linked sample person in Russian
- **WHEN** a user copies and pastes, or duplicates, a card linked to a sample Tree person while the interface is in Russian
- **THEN** the canvas-only copy shows the same Russian name and the same portrait, and keeps them after switching language, reopening or exporting the canvas

### Requirement: Copied objects keep their lines

Copy and paste, Duplicate and Cut and paste SHALL bring the lines among the objects they take: a line comes along when both its cards, both partners of the couple it starts from, or the line it is attached to come along. Family lines SHALL bring their board family with only the members those lines join, with parentage to the parents that come along. Lines to objects left behind SHALL stay behind, and a paste SHALL NOT change the originals or the Family Tree.

#### Scenario: Copy a family with a note
- **WHEN** a user copies two partners, their child and a note whose line is attached to the partner line, and pastes them twice
- **THEN** each paste has its own partner line, child line and note line between the copies, and its own family of the copied people, in one Undo step
- **AND** a line from a copied card to a card left behind is not copied

#### Scenario: Identity and layout of pasted objects
- **WHEN** objects, people, families and lines are pasted
- **THEN** they SHALL get new board IDs, except that cut people keep theirs
- **AND** each reference, branch, bend and family rail SHALL move with the cards, and line styles, visibility and panel membership SHALL be kept

### Requirement: Portrait cards keep a steady photo

A person card in the Photo (portrait) style SHALL draw its photo or initials at one size and position for every card of the same size, whatever the name, the name size or the semantic stage, on the canvas and in exports; the photo SHALL NOT shrink to make room for text, and the card SHALL NOT grow.

#### Scenario: Long and short names at the largest name size
- **WHEN** portrait cards of one size show "Новое дитя", "Д" and a long three-part name at the largest name size
- **THEN** their photos have the same size and position, and the long name ends its last line with "…"

#### Scenario: A name that does not fit
- **WHEN** a name needs more room than the card has below the photo
- **THEN** it SHALL take at most two lines and end with an ellipsis, and dates and maiden names give way first
- **AND** a card that shows less than the whole name SHALL offer it on pointer hover, and the inspector SHALL show it in full

### Requirement: Place card content scales together

A place card SHALL draw its icon, gap and name at one size that follows the chosen font size, vertically centered, on the canvas and in exports. Its icon SHALL be hideable in the item settings.

#### Scenario: Change the font size
- **WHEN** a user changes the font size of a place card
- **THEN** an automatically sized card takes the size of its content, and a card of a manual size keeps its size
- **AND** content that does not fit a manual size becomes smaller as a whole, without clipping or overlap

#### Scenario: Hide the icon
- **WHEN** a user turns off Show icon for one or several place cards
- **THEN** the icon and its space are removed on the canvas, in library previews and in exports, in one Undo step
- **AND** the setting is kept in the canvas file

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

#### Scenario: Move or resize a panel with hidden contents
- **WHEN** a user drags a panel, alone or in a mixed selection, or resizes it, while some of its contents are hidden
- **THEN** the hidden contents move with the panel as its visible contents do and stay in the panel while they are fully inside it, also after they are shown again and after Undo and Redo
- **AND** a hidden object that is not in the panel never joins it, and locked contents keep their current behavior

#### Scenario: Type a panel position
- **WHEN** a user types a new X or Y for a panel in the inspector
- **THEN** its unlocked contents, hidden ones included, and the lines that follow them move with it as when dragging, in one Undo step, and stay in the panel

### Requirement: Link indicators on the canvas

One canvas setting, off by default, SHALL show or hide a link indicator on every object that can be linked: person cards, place cards and stickies. Each object SHALL be able to override the setting and to follow it again. An indicator only reports; it SHALL NOT change a record or the sync actions in the inspector and context menu.

#### Scenario: Turn the indicators on
- **WHEN** a user turns on Show link indicators in the canvas settings
- **THEN** every person card, place card and sticky without an override shows its state with the same mark in the same place: canvas only, linked and matching, linked but different, or link needs attention
- **AND** the accessible name of the object states it in words, and one Undo step restores the setting

#### Scenario: Override one or several objects
- **WHEN** a user chooses Show, Hide or the canvas setting as the link indicator of the selected objects
- **THEN** only those objects change, in one Undo step, and a later change of the canvas setting does not affect an override
- **AND** Reset to default makes an object follow the canvas again

#### Scenario: Either record changes
- **WHEN** the object or its linked person, place or note is edited or synced
- **THEN** the indicator shows the new state; a person card is compared by the facts of the Family Tree review

#### Scenario: Save and export
- **WHEN** a canvas is saved, reopened or exported
- **THEN** the setting and the overrides are kept in the canvas and its `.ggboard` file, and PNG, PDF and SVG exports leave the indicators out
- **AND** a file saved without the setting opens with the indicators off

### Requirement: Canvas lines attach to other lines
A line on the canvas SHALL be able to start from and end on another line. A line attached to a line is always visual and never part of Family Tree sync. The point in the middle of a partner line still adds a family child when the other end is a person's top socket.

#### Scenario: Drawing a line to or from a line
- **WHEN** the Connect tool points at a line, or Enter is pressed on a focused line with that tool
- **THEN** a dot SHALL show where the new line attaches, snapping to the middle of the line, and a click SHALL start or finish the new line there without selecting or moving the line underneath
- **AND** a line SHALL NOT attach to itself or repeat an existing attachment

#### Scenario: Following the line underneath
- **WHEN** a card, route point or shared family line moves
- **THEN** every line attached to an affected line, directly or further along, SHALL follow during the move and after it
- **AND** hiding only the line underneath SHALL keep attached lines visible, while hiding its cards hides them

#### Scenario: Removing the line underneath
- **WHEN** a line or a card is deleted
- **THEN** lines attached to a removed line SHALL be removed with it, a message SHALL say how many, and one Undo SHALL restore everything
- **AND** when Sync merges family lines, attached lines SHALL move to the line that stays

#### Scenario: Saving attached lines
- **WHEN** a canvas is reopened, exported or imported
- **THEN** attached lines SHALL keep their place, and a `.ggboard` file whose line is attached to a missing line or leads back to itself SHALL be rejected

### Requirement: Width and line style of lines and outlines
Canvas lines, drawings and the outlines of cards, shapes and other items that have one SHALL offer the same four line styles: solid, dashed, dotted and short-long dashes. The creation tools, the inspector of one item or connection, the appearance of several and the canvas defaults SHALL use one control: the width, then the line style, on one row. The line style opens a compact menu of drawn samples without visible names; each sample has a localized name and works with the keyboard.

#### Scenario: Choosing a line style
- **WHEN** a style is chosen for one item, for several, or for a default
- **THEN** it SHALL change in one Undo step, keep the focus on the control, and leave the settings of the creation tools as they are
- **AND** several items with different widths or styles SHALL show Mixed, and the line style SHALL be disabled while the line or outline is removed

#### Scenario: The same style everywhere
- **WHEN** an item with any of the styles is drawn on the canvas, shown while it is created, saved, reopened or exported to PNG, SVG or PDF
- **THEN** it SHALL keep its style, with dashes that grow with the width so that gaps never close

### Requirement: Visual lines between matching sockets
An automatic visual line between two top sockets or two bottom sockets SHALL leave both cards outward and run past the outer one with room for its width, never along or through the edges of the two cards. The line shown while drawing SHALL be the line that is created. Lines bent by hand, family lines and lines made visual from a shared family line keep their own routes.

#### Scenario: Cards side by side or offset
- **WHEN** a visual line joins two top sockets, or two bottom sockets
- **THEN** its level part SHALL lie above the higher card, or below the lower one

#### Scenario: One card behind the other
- **WHEN** the line to the farther card would cross the nearer one
- **THEN** it SHALL pass around the nearer card's side

### Requirement: Available connection points
With the Connect tool, sockets and the points in the middle of partner lines SHALL show on every card, whether or not "Always show connection points" is on. Once a line is started, only the points it can end on SHALL stay, following the rules that decide whether the connection is created. Showing them never changes lines or records.

#### Scenario: Before a line is started
- **WHEN** the Connect tool is on and no line is started
- **THEN** all sockets and family points SHALL show in one neutral style

#### Scenario: Sockets look the same everywhere
- **WHEN** a card's sockets show because it is selected, the Connect tool is on, "Always show connection points" is on or the card is pointed at
- **THEN** every socket SHALL look and respond like the sockets of a selected card

#### Scenario: While a line is drawn
- **WHEN** a line is started from a socket, a family point or another line
- **THEN** points that make a family connection SHALL be filled green, points that make a visual line SHALL be gray rings, and the starting point SHALL stay marked
- **AND** points that cannot take the line, including repeated connections, SHALL stay hidden until pointed at, and then show the reason
- **AND** switching between family and visual connections SHALL update the points

#### Scenario: Pointing at and choosing a point
- **WHEN** the pointer reaches an available point
- **THEN** it SHALL stand out and a click SHALL use it without selecting or moving its card

#### Scenario: Pointing at a card
- **WHEN** "Always show connection points" is off and the pointer is over a card with the Select or Pan tool
- **THEN** that card's sockets SHALL show, and pointing at one SHALL make it stand out
- **AND** a click on a socket SHALL start a line from it without selecting or moving its card

#### Scenario: Always show connection points
- **WHEN** "Always show connection points" is on
- **THEN** every card's sockets SHALL show, stand out when pointed at, and start a line when clicked

#### Scenario: Zooming and finishing
- **WHEN** the canvas is zoomed in or out
- **THEN** sockets and family points SHALL scale with the canvas, the same size on every object, and never get smaller than 10px on screen
- **AND** below 25% zoom the sockets and family points of every object SHALL hide together, unless the Connect tool is on
- **AND** finishing or cancelling the line SHALL return to the neutral style or, when the tool closes, clear the points

#### Scenario: Large canvases
- **WHEN** a line is started, refused, cancelled or left on a canvas with thousands of cards
- **THEN** only its preview, the available points and the tool controls SHALL change, without redrawing cards, lines or the list of canvas items
- **AND** finishing or undoing a line SHALL look up cards, families and obstacles once for the whole redraw, with the same routes as routing each line alone

### Requirement: List of canvas items
The list SHALL present every item that matches the search and filters in canvas order, and SHALL keep only a bounded run of rows around its visible part in the page. All actions SHALL work with the whole list.

#### Scenario: Scrolling a long list
- **WHEN** a canvas has thousands of items and the list is scrolled
- **THEN** the visible part SHALL be filled with rows and the list SHALL keep its full height

#### Scenario: Working across rows that are not shown
- **WHEN** a range is selected with Shift, an object is dragged past the edge of the list, or a row is renamed, folded or reached with Tab after scrolling away
- **THEN** the result SHALL be the same as if all rows were in the page
- **AND** the focused, renamed or dragged row SHALL keep its state while it is out of view

### Requirement: Family lines made visual
Make visual only SHALL turn the selected family lines into visual lines in one step, without a dialog. The canvas keeps its look, the lines leave Family Tree sync, and Family Tree records and cards do not change. A help icon beside the action SHALL explain this on hover and keyboard focus.

#### Scenario: Converting lines to children
- **WHEN** a line to one child, or the shared line to several children, is made visual
- **THEN** every selected line SHALL start from the middle of the line between both parents, or from the only parent's card, and keep sharing one trunk
- **AND** the partner line and lines that were not selected SHALL stay family lines

#### Scenario: Converting a partner line
- **WHEN** a partner line is made visual
- **THEN** its lines to children SHALL become visual with it, and a message SHALL say how many

#### Scenario: Arrowheads on a shared line
- **WHEN** visual lines that share a trunk have arrowheads
- **THEN** Start SHALL draw one arrowhead at the parents, End one at each child, and Both all of them
- **AND** newly converted lines SHALL have no arrowheads

#### Scenario: After the conversion
- **WHEN** converted lines are moved, saved, reopened or exported
- **THEN** they SHALL keep the shared trunk, and one Undo SHALL restore the family lines
- **AND** sync SHALL still offer the Family Tree's own relationships

### Requirement: Visual lines made family lines
Make family line SHALL turn selected visual lines between people into family lines. A menu lists every meaning the lines can have as a sentence with the people's names, none of them preselected, and choosing one converts in one Undo step. New partners start as married and children as biological. Family Tree records do not change until a sync is applied.

#### Scenario: Choosing the meaning of a line between two people
- **WHEN** the menu opens for one visual line between two people
- **THEN** it SHALL offer partners, either person as the other's parent, and siblings
- **AND** when lines to children are attached to it, it SHALL also offer partners together with those children
- **AND** a single meaning SHALL still be shown as a choice, long names SHALL wrap inside their row, and a meaning that is not possible SHALL stay in the list with its reason

#### Scenario: Converting lines to children
- **WHEN** selected visual lines start from one line between two people, or from one person's card, and end on other people
- **THEN** the menu SHALL offer them as the children of that couple or person, and a visual line between the parents SHALL become a partner line with them
- **AND** other lines attached to the converted lines SHALL stay visual

#### Scenario: A relationship that cannot be made
- **WHEN** a relationship already exists on the canvas or would make a person their own ancestor
- **THEN** its choice SHALL stay visible with the reason and do nothing
- **AND** lines to other objects, or attached to any other line, SHALL NOT offer the action

#### Scenario: A biological parent is already recorded
- **WHEN** a converted line would give a child a second biological father or mother, or a third biological parent
- **THEN** that parentage SHALL stay unknown and a message SHALL say so

#### Scenario: Look after the conversion
- **WHEN** a visual line becomes a family line
- **THEN** it SHALL keep its color, width and pattern and lose its arrowheads
- **AND** ends on other card sides SHALL move to the sides the relationship uses, with an automatic route

### Requirement: Canvas toolbar groups and width fit

The canvas toolbar SHALL show history, modes (Select, Pan, Draw, Connect) as icons in a tray of fixed width, objects (Person, Place, Image, Note) and layout tools (Text, Panel, Shapes) as icons, with Sync and Export on the right. Every toolbar button SHALL have a tooltip naming its action. Tools SHALL never be truncated: labels drop by group, then groups move into More. Split tools SHALL behave the same at every width.

#### Scenario: A user switches tools
- **WHEN** a user changes between Select, Pan, Draw, Connect or a placement tool
- **THEN** no toolbar button SHALL move, and the active tool SHALL show as pressed

#### Scenario: The window narrows
- **WHEN** the tools no longer fit the toolbar at any width
- **THEN** object labels SHALL drop together first, then the Sync and Export labels, and a hidden Sync label SHALL leave its count as a badge
- **AND** if they still do not fit, layout, Export, objects, Sync and history SHALL move into More in that order, while the modes always stay

#### Scenario: A user opens More
- **WHEN** a user opens More while groups are hidden
- **THEN** it SHALL list the hidden tools under the toolbar's group headings, with Sync before Export and the Sync count in its name

#### Scenario: A user adds a note
- **WHEN** a user chooses Note
- **THEN** a sticky note placement SHALL start, and the Note menu SHALL offer Sticky note and Existing note…

### Requirement: Formatted notes are drawn as canvas text

Formatted stickies and text items on the canvas SHALL be drawn as text in the board fonts, laid out like their PNG, SVG and PDF export, with headings, lists, quotes, inline formatting, colors and links kept. The canvas SHALL be drawn at the screen's pixel density, up to three times a standard screen. It SHALL draw exactly the screen pixels its box covers, and glyph edges SHALL be one screen pixel wide at any screen scale.

#### Scenario: Zoom a formatted note

- **WHEN** a user zooms or pans across a board with formatted notes, including notes linked from Notes
- **THEN** their text SHALL stay as sharp as text written on the canvas, without a new layout for each zoom
- **AND** semantic zoom SHALL still hide note content at marker size and restore it on zoom-in
- **AND** the export fonts SHALL load only when a formatted note is drawn or a PNG, SVG or PDF is prepared

#### Scenario: Fractional screen scale

- **WHEN** the board is shown at a screen scale such as 125%
- **THEN** the browser SHALL show the canvas without rescaling it, so card and note text is not softened

#### Scenario: Change a formatted note

- **WHEN** the note's content, size, theme or language changes
- **THEN** the note SHALL be laid out again, and it SHALL show its page copy until the new layout is ready

### Requirement: Life dates in lists

Lists, pickers, side panels and dialogs that show a person's dates under the name SHALL word them as the Family Tree card does, on one line, through `personLifeDates`. They SHALL NOT add words such as “Born”, “Died” or “Living” to a date. Compact lists show only the years.

#### Scenario: Show a living person

- **WHEN** a list shows a living person
- **THEN** it shows only the birth date
- **AND** when no birth date is recorded it shows no dates, no `?` and no empty line

#### Scenario: Show a person who is not recorded as living

- **WHEN** a list shows a deceased person or one whose living status is unknown
- **THEN** it shows `birth – death` with `?` for the side that is not recorded
- **AND** it shows the living status when neither date is recorded
