## ADDED Requirements

### Requirement: One dialog exports a canvas

Every canvas export entry point SHALL open one Export canvas dialog that offers the editable `.ggboard` file, PNG, PDF and SVG as a labelled single choice with a non-color selection indicator and a format-specific export action. It SHALL open on the last exported format, or PNG when there is none.

#### Scenario: A user previews and exports a format

- **WHEN** a user chooses a format
- **THEN** the dialog SHALL prepare that file, show it (a picture for PNG and SVG, the pages on paper for PDF, a contents summary for the editable file) with its file size and, for images, its locale-formatted pixel dimensions, and Export SHALL download that same file
- **AND** PNG SHALL choose a safe bounded resolution automatically and recommend SVG when a large canvas requires significant downscaling
- **AND** SVG SHALL keep standalone vector geometry and text, including formatted notes, with each raster photo embedded once
- **AND** PNG, SVG and PDF SHALL draw text in Inter, and SVG SHALL embed the characters it uses
- **AND** PNG, SVG and PDF SHALL draw item shadows as the canvas does, and empty notes without the editing hint
- **AND** an option, off by default, SHALL add the canvas's background pattern to PNG, SVG and PDF in its canvas position

#### Scenario: Export is cancelled, fails or becomes outdated

- **WHEN** the dialog closes or the format changes while a file is prepared
- **THEN** no file SHALL be downloaded for the abandoned work, and only one file SHALL be prepared at a time
- **AND** a failure SHALL show its reason with a retry while the other formats stay available
- **AND** a file prepared before the canvas changed SHALL NOT be downloaded

#### Scenario: A canvas has no visible objects

- **WHEN** a user exports an empty canvas
- **THEN** PNG, PDF and SVG SHALL explain that there is nothing to show, and the editable file SHALL remain available

### Requirement: A canvas exports to a vector PDF

PDF export SHALL draw the whole visible canvas, including formatted notes, as vector shapes and selectable text with embedded fonts and photos, and links in notes SHALL stay clickable. It SHALL offer Canvas size, Fit to one page and Split into pages, with A4, A3 and Letter in automatic, portrait or landscape orientation for the last two. The PDF libraries SHALL load only when a PDF is prepared, and the export fonts only when a PNG, SVG or PDF is.

#### Scenario: A user splits a canvas into pages

- **WHEN** a user chooses Split into pages
- **THEN** the canvas SHALL be spread over pages at a readable scale without cropping, neighbouring pages SHALL repeat a strip, and each page SHALL show its row, column and number in the margin
- **AND** the preview SHALL show every page

#### Scenario: A PDF cannot keep everything as it is on the canvas

- **WHEN** one page would print text too small to read, the canvas exceeds the largest PDF page, or text uses characters the PDF font lacks
- **THEN** the dialog SHALL say so: respectively suggesting Split into pages, stating the reduced scale, or stating that this text is placed as a picture

## MODIFIED Requirements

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
