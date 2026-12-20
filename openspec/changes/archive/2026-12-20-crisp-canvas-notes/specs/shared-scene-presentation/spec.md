## ADDED Requirements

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

## MODIFIED Requirements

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
