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
