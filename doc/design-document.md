# GeneoGraph Prototype: Current Design and Engineering Guide

**Status:** Source-based design guidance; this document is not a browser QA record.
**Scope:** The working prototype in `src/`, not a specification of a shipped service.

## 1. What this document describes

GeneoGraph is a project-based family-history research workspace. The prototype connects a structured family tree with person profiles, photographs, research files, notes, places, and free-form Geneograph boards. It demonstrates interactions and visual direction with seeded sample data. It is not a durable multi-user application.

## 2. Running the prototype

- Run `npm ci` and `npm run build`, then serve `bin/` over HTTP(S) (for example `npm run serve:bin` -> `http://127.0.0.1:8000/`). Direct `file://` opening of `bin/index.html` is not supported. There is no framework or backend; Rollup produces the self-contained artifact.
- `src/index.html` contains the shell and ordered stylesheets and classic deferred scripts. Script order matters: most share a global scope. The shell names only the generated `vendor.bundle.js` (a module script, which runs in order with the deferred scripts) and `vendor.css`; npm libraries enter through `build/vendor-globals.js`, and libraries few sessions need, such as Mammoth and read-excel-file, are dynamic imports loaded on first use. `src/browser-config.js` loads before the geocoder and holds empty checked-in credential defaults; `src/core/geocoder-adapter.js` handles browser geocoding.
- Styles, behavior, seed records, state, and localization are grouped under `src/core/`, `modules/`, `shared/`, `seed/`, and `localization/`. Static media lives in `src/assets/{photos,documents,covers,ui,boards}/`; npm packages installed in `node_modules/` support document and board export/preview paths.
- Quill and MapLibre CSS come from the bundled `vendor.css`. Hosted Places lazily imports the copied MapLibre GL JS ES module and uses OpenFreeMap vector basemaps. Interactive Geoapify geocoding runs directly in the browser with invisible LocationIQ fallback; automatic import lookup uses one configured provider without fallback. GitHub Pages injects restricted browser credentials into the published artifact from Actions secrets; they remain visible to browser visitors. See `doc/browser-geocoder-setup.md`. When interactive map rendering is unavailable, Places retains its list and manual coordinate editing.
- The GitHub Pages workflow (`.github/workflows/deploy-prototype.yml`) installs the pinned npm dependencies, builds the bundled `bin/` artifact, writes a deployment-only `bin/browser-config.js`, and publishes `bin/` on pushes to `default`. A feature branch does **not** receive this deployment configuration merely by opening a PR. Local and published behavior still require separate verification. Pull requests into `default` run the read-only `Validate pull request` workflow (`.github/workflows/validate-pull-request.yml`): the catalog check, the build and `npm test`, with no secrets and no deployment.

The main shell exposes a top bar, project/module navigation, workspace, right inspector, modals, and toasts. The visible modules are **Family Tree, People, Geneograph, Albums, Archive, Notes, and Places**. Each module tab has a one-line tooltip (`common:moduleHints`) that tells similar modules apart; the tabs are not grouped. Choosing the open module's tab again leaves an open canvas, album or profile for its list (Back returns to it), and Home opens the project overview, then the projects library. `Publish` is an empty placeholder (`src/modules/publish/publish.js`) that is intentionally absent from the active module list in `src/core/runtime-config.js`.

## 3. Product and interaction principles

| Principle | Current design consequence |
| --- | --- |
| One research project, connected views | Records are scoped by project and referenced by stable IDs across modules. A profile, board card, photo, or place should not become an independent copy of the underlying record by accident. |
| Structured genealogy plus visual exploration | Family Tree is relationship-oriented; Geneograph is a flexible research canvas. They share people but have different layout and editing rules. |
| Direct manipulation with an inspector | Select an object to reveal relevant content, appearance, layout, and geometry controls. Multi-selection exposes only sensible shared operations. |
| Explicit provenance | Board-only and project-linked media or places are distinguished. Visual connection arrows do not imply a genealogical relationship. |
| Prototype truthfulness | Working local actions must be distinguished from simulated import, publishing, persistence, or service integrations. |

The visual identity uses the approved GeneoGraph v3 semantic palette: Soft Neutral Light and Neutral Charcoal Dark, Heritage Green for primary interaction, and category accents for content identity. `src/core/palette/geneograph-v3.css` owns UI color values; `src/core/foundation.css` owns aliases plus type, spacing, border, and motion tokens. Branded heroes use Heritage Green container/on-container in each theme. Geneograph uses compact tool surfaces and a dotted/grid-capable canvas; explicitly authored board colors remain content values. Avoid treating the old document's individual bug-fix notes as lasting design rules.

### Assessing changes to connected workflows

Assess the complete affected user journey before choosing an implementation. Reported symptoms and screenshots are evidence of a problem, not the full definition of success. Follow relevant shared components and data dependencies; keep the resulting edits focused on the intended outcome.

For stateful interactions, review the relevant initial, selected, staged, canceled, and applied states, including missing and already-linked records and both transfer directions. Status and grouping, displayed differences, available actions, previews, and saved results must describe the same operation. An automatic connection must not make a needed action disappear when the user reviews the other person.

Evaluate the whole affected section for clear hierarchy, balanced placement, readable content, and understandable actions rather than judging individual controls in isolation. Reuse shared interaction patterns and styles. Separate what code and regression checks establish from what still needs visual or interaction verification. If browser QA is blocked or delegated, continue data-flow assessment and report what remains unverified.

Interactive person search uses shared order-independent partial tokens against one candidate, including recorded name components and localized display names. Person pickers retain their context-specific metadata, eligibility, sorting, limits and empty-query behavior. Mixed record searches retain existing text matching and additionally match individual linked people where person names are already searchable. See [Person search](../openspec/specs/person-search/spec.md) for the behavior contract.

## 4. Architecture and state

### Runtime organization

- `src/seed/sample-data.js` creates the `sampleData` graph and its empty lists. `seed/whiskerfield-genealogy.js` and `seed/whiskerfield-research.js` fill in the sample project (`whiskerfield`), which is listed first, selected at startup and used by the product tour; all its record IDs start with `wf-`. `seed/seed-genealogy.js` derives the timeline once and `seed/seed-boards.js` loads the authored canvases at their dependency points. Startup leaves authored evidence references intact. Implemented detached draft preparation and the requirements for future V1 backup and restore are described in the [Project data contract](project-data-contract.md). Geneograph canvas/paint factories live in `modules/geneograph/geneograph-runtime.js`; Archive Source helpers and Notes model helpers remain in their feature modules.
- The seeded Geneograph boards are data-only scripts in `src/assets/boards/`, loaded before `src/seed/seed-boards.js`: `whiskerfield-names-on-the-back.js` and `whiskerfield-family-research.js`. The adapter validates each payload and assigns it to the project and board collections named in its entry. To replace the bundled seed, update the asset in its `window.GENEO_SEED_BOARD_ASSETS.push(...)` format and preserve valid board and project IDs. For another seeded board, use distinct IDs and load its script before `seed/seed-boards.js`. No conversion tool is currently checked in. `.ggboard` remains the portable import/export format.
- `src/core/state-tree-core.js` owns central UI state and the Tree projection; place name resolution lives in `modules/places/place-record-helpers.js`, intentional backdrop dismissal in `shared/modals.js` and the live rich-text editor state in `shared/rich-text.js`; `src/core/app-shell.js` dispatches rendering. Feature behavior lives in `src/modules/{projects,family-tree,people,geneograph,albums,archive,notes,places,publish}/`; Publish is an empty placeholder and remains disabled in navigation.
- `src/shared/` contains cross-view media, relationships, date/place fields, and actions. Geneograph board files, PNG export, and Tree transfer/import have focused files under `src/modules/geneograph/`.
- DOM rendering and event binding are largely imperative. This is an extracted multi-file application, but not yet a modular ES-module architecture or a persistent domain layer.

### Architectural views

This responsibility map describes the existing classic-script application, not ES-module imports or a proposal to reorganize it. Arrows indicate typical use/coordination, not an exhaustive dependency graph. Cross-module dependencies remain possible because scripts share globals. See the [source map](source-map.md) for actual owners and load-order edges and [code style](code-style.md) for implementation conventions.

```mermaid
flowchart TD
    Shell["Core shell and UI state"] --> Features["Feature views and commands"]
    Features --> Shared["Shared controls and services"]
    Features --> Read["Project read model and providers"]
    Read --> Records["In-memory canonical project records"]
    Features --> Records
    Features --> Graphs["Tree and Geneograph adapters"]
    Graphs --> Scene["Shared scene presentation"]
```

Feature commands retain responsibility for authored mutations; the read model is a disposable projection, not a second store. Shared scene primitives are consumed by the two graph adapters without owning genealogy records. See [project read model](../src/core/project-read-model.js), [read providers](../src/shared/project-read-providers.js), [scene presentation](../src/shared/scene-presentation.js) and [bootstrap mutation tracking](../src/core/bootstrap.js).

```mermaid
flowchart LR
    Edit["Feature command"] --> Records["Canonical records"]
    Edit --> Boundary["Mutation tracking"]
    Boundary --> Invalid["Invalidate affected domains"]
    Invalid --> Read["Rebuild projections as needed"]
    Records --> Read
    Read --> Views["Updated feature views"]
    Switch["Project switch or replacement"] --> Dispose["Dispose retained project model"]
```

Mutation helpers track edits and invalidate derived projections; the owning operation still handles validation, atomicity or rollback where required. Detached import validation precedes publication of new project data. UI-only selection and navigation are not authored edits. Cache keys, domain revisions, project identity and variants determine retention; replacement/disposal prevents reuse across project generations. Read-only projections borrow records rather than cloning or transferring ownership.

Shared globals, imperative rendering and browser-memory storage are current prototype constraints, not requirements for a future desktop architecture. Existing large files and compatibility paths need cohesion review, not automatic splitting. See [review findings](code-review/findings-register.md) for known gaps.

### Source of truth and lifetime

The prototype's project, person, relationship, note, media metadata, place, and board changes primarily mutate browser memory. Reloading restores the seeded experience rather than a saved account. Some interface preferences use browser storage; that is not project persistence. A downloaded `.ggboard` file is an explicit portable board snapshot, not autosave. Browser-local uploads and archive document imports have limited session lifetime unless exported through an applicable flow.

Use IDs and project scoping when resolving records. Derive display labels, counts, and links from canonical records where possible. Do not infer a stable domain field from a translated label or an inspector string. Board overrides are distinct from board defaults and from person data.

### Record ownership

| Record or state | Owner in the prototype | Important distinction |
| --- | --- | --- |
| Project and default person | Central sample-data graph | A blank project can be created in memory, but there is no account-backed save. |
| Person and family relationships | Project data | People, Profile, and Family Tree resolve shared IDs. A Geneograph card may display that person without owning the canonical Tree record. |
| Photo and album metadata | Project data | A project photo may be reused in profiles and boards. A board-only avatar asset has different scope. |
| Archive, note, and place records | Project data | Browser-local imported binaries have a shorter lifetime than their visible metadata. |
| Geneograph board and board-person records | Selected project | Multiple cards may refer to one board person. Nodes, connection routing, and board assets belong to the board. |
| Canvas/card/connection defaults | Geneograph board | Inherited appearance can change when a default changes. An explicit node or line override should not. |
| Active tool, selection, viewport, and open popovers | UI session | These are interaction state, not genealogy facts. Creation-strip choices are board-scoped and temporary. |
| Language, continuation, Welcome card and Support card preferences | Browser storage | Remembered UI preferences do not imply durable project data. |

When removing or replacing a record, inspect all references to its ID and the effect on both structured views and board views. When changing a board default, test inherited and customized objects separately. When editing a person photo, distinguish the project portrait, Geneograph board-person override, and an individual card's Photo visibility.

### Localization

Interface text lives in the EN/RU i18next catalogs under `locales/`; `src/localization/i18n.js` owns the language runtime and state, and `src/localization/sample-provenance.js` owns sample-record display text (see [localization architecture](localization-architecture.md)). New visible actions, empty states, errors, tooltips, and accessibility names need both languages. Keep canonical data and machine identifiers separate from translated display text. Localization completeness needs testing rather than assumption. Run `node scripts/check-localization-catalog.cjs` after localization edits; the Pages workflow also runs it before publishing.

## 5. Shared application flows

**Projects.** A user can navigate projects, create a blank tree, or import a GEDCOM 5.5 or 5.5.1 file locally. The text encoding (UTF-8 or Windows-1251) is recognized automatically, and an unsupported version is named with the next step. The preview shows supported records and warnings. A successful import creates a separate in-memory project and opens its Family Tree. The project overview retains the import report for the session. Reloading discards the import and later edits.

**Search, sorting, and selection.** People and other collections provide module-specific search, filters, sorting, selected items, and batch actions. Keep filter logic on stable record fields, preserve selection context when opening detail views, and show mixed values explicitly rather than silently taking the first selected object's value.

**Dates and places.** Genealogy dates may be exact, approximate, ranged, or unknown. Display and input logic should preserve the recorded value and uncertainty rather than treating every date as a JavaScript timestamp. Place references should be resolved through project or board context; a typed map result and a board-only place have different consequences.

**Modals and feedback.** Creation/editing dialogs stage input, expose a clear primary action and cancel path, and return actionable errors. Long lists and forms scroll inside the modal while footer actions stay visible. A rejected save moves to the field, marks it and gives the reason beside it, and Enter in a text field saves in every person window. Closing with unsaved changes asks in one confirmation (`openDiscardChangesConfirm` in `shared/modals.js`): a small card over the open editor, a bottom sheet on phones, with Continue editing and Discard changes; leaving changed project settings keeps its own dialog, which can also save. Tooltips and toasts support feedback but should not be the sole carrier of essential state.

### Shared search input continuity

Compatible main-view search refreshes retain the connected native input and its caret while updating result regions. The shared lifecycle accepts the current query immediately, coalesces result work and discards superseded view updates. Module-specific filters, selection and detail lifecycles remain authoritative. See [shared search input](../openspec/specs/person-search/spec.md).

### Right-sidebar record previews

Every section stays in place when it has no records: the same header with its count (such as "0 photos"), chevron and add action, and a short localized message such as "No photos linked to this person." when open. People Profile's connected records follow the same rule. Summary chips, unlike sections, are left out at zero. When the heading names the resource, the add action for photos, files, notes, sources and places shows only "+ Add" and keeps the full label, such as "Add sources", as its accessible name; other actions, such as "+ Tag people", and standalone buttons and dialog titles keep their full wording.

Across Family Tree, People, Places, Albums, Archive and Notes, right-side inspectors display **all** Timeline, Relationships, People, Events, Places, Collections/Albums, Checklist items and historical/alternative names. The Places inspector keeps its existing grouped People/Events preview (five person groups, three events per person and three other events, with a Show all control).

For connected records, show up to **9 photos** (three columns in thumbnail grids) and **10 files, 10 notes and 10 sources** per section. Related notes use the 10-note limit. The Notes editor is an exception for linked photos: it shows **all** photos. Preserve true totals and access to full record sets via the established navigation/actions; truncation never deletes data. These rules apply to **right-side inspectors** only, not People Profile's connected-record explorer, left navigation, Geneograph, Projects or Publish.

## 6. People, Profile, and Family Tree

### Project read model and performance

Canonical records remain local to the session. The shared read model lazily retains project-owned indexes only for the active project. People and Profile use the person and family providers. Directory search, filters and sorting use the complete lightweight population, then render only the visible page and selected preview. Profile resolves one person and relevant families without preparing the directory. Other modules adopt the same boundary incrementally. The canvas finds its own records through lookups that last for one synchronous pass (`geneoWithDiagramIndex` in `geneograph-layout.js`): drawing all lines, measuring the content or building the items list. Code inside a pass must not change the canvas.

Keep UI-critical reads lightweight and synchronous. Render available primary content before optional expensive work. For secondary work, yield in bounded chunks when using the main thread. Awaiting alone does not reduce CPU work. Use a local worker only when measurement justifies it. On HTTP(S) origins, Family Tree ELK 0.12.1 layout solves (~94% of cold large-tree latency in Diagnostics) run in one persistent local Web Worker (`src/shared/elkjs/layout-worker.js` via `src/shared/elk-layout-service.js`) with real `terminate()` cancellation on supersede or exit, while worker-restricted environments fall back to one persistent reusable hidden iframe (`src/shared/elkjs/layout.html`) where in-progress solves remain main-thread blocking and cancellation suppresses stale replies honestly without interrupting synchronous execution. Future remote execution would need explicit product approval, consent, data minimization and synchronization design. Core workflows remain usable on local HTTP servers (`npm run serve:bin`).

An expensive job should carry the project ID, active generation and input revision. Coalesce work for identical current inputs when needed, expose pending/progress/error states where relevant, and distinguish an unknown result from zero. On a project switch or dependency change, cancel work or discard obsolete results. Check the generation and dependency token before publication. Results are disposable. The current foundation runs synchronously and introduces no general job executor.

### Interpreting performance diagnostics

The local diagnostics recorder distinguishes synchronous operation duration, asynchronous completion, and a browser frame opportunity. The latter is the time to an animation-frame callback. It does not establish paint, presentation, image decoding or input latency. Browser long-task observation is optional and only runs in Detailed all-module recordings because native entries cannot reliably identify the app module. Its aggregates are page-wide. Unsupported and excluded metrics are explicitly labeled. Use browser DevTools when the recorded operation leaves browser rendering, decoding or individual network steps unresolved.

Provider, stage and child-operation timings are inclusive and may overlap. Inspect the cold provider build and warm reuse first. Compare filter/sort, visible detail, markup/DOM insertion and evidence or analysis individually. A missing stage or count means it was unmeasured. A recorded zero is a measured value. See the [coverage inventory](source-map.md#application-diagnostics-instrumentation) and [recording protocol](../tests/README.md#performance-diagnostics-recording-checklist).

### People and Profile

The People directory presents project people with search/filter/sort and bulk operations. Column defaults are selected once at first directory mount using the available table width (omit Death place, then Birth place if necessary). The complete selection is retained in application memory: resizing, navigation and unrelated checkbox changes do not adjust other columns. The Columns dialog applies its draft exactly or discards it on Cancel; Reset previews a fresh width-based default configuration for Apply. Horizontal scrolling remains available with sticky Actions. A person's role relative to the project's default person is derived from relationships, not maintained as a separate manually edited label. The People right inspector's focus control opens Family Tree with the inspected person focused and centered, including an already-focused person. Profile brings identity, life facts, relations, photos, notes, places, and research connections together. Add/Edit Person uses the shared person model; changes can be reflected in other views of that record.

Names include given, middle, surname, and where recorded a maiden surname. Living status and life dates affect display and privacy-oriented copy. Portraits resolve a primary project photo where available and otherwise use initials. Photo selection and association are prototype interactions over the current in-memory data; they do not upload to a production media service.

The directory keeps one project-scoped query context keyed by input revisions, reference person, language and source links. Search and filters still evaluate the full population before pagination. Only the visible page is prepared for display. Profile resolves the selected canonical person directly and shares connected records and timeline events between the hero and its panels.

**Performance check (#452).** Headless Edge on Windows, with 25 rows per page. These are synchronous entry and render measurements, excluding later paints and image decoding. The stress baseline used the issue's default revision for the changed files on the same local static server. Cold stress entry includes first activation of the fixture, which was removed on 21 December 2026.

| Workflow | Whiskerfield before → after | Imported 6,481-person project before → after | 6,481-person stress fixture before → after |
| --- | ---: | ---: | ---: |
| Cold People entry | 67 → 53 ms | 15,083 → 61 ms | 11,050 → 408 ms |
| Warm directory | 17 → 14 ms | 15,427 → 23 ms | 7,245 → 36 ms |
| Open Profile | 26 → 24 ms | 14,999 → 24 ms | 6,312 → 6 ms |
| Switch Profile | 19 → 17 ms | 15,308 → 10 ms | 6,145 → 6 ms |
| Return to directory | 16 → 18 ms | 15,361 → 24 ms | 6,797 → 39 ms |
| Page, search, sort, filter | 10–16 → 8–18 ms | 14,504–15,398 → 15–29 ms | 6,354–7,226 → 9–53 ms |

On the large projects, warm directory preparation changed from 32,405 detailed records and five relationship graph builds to 25 detailed rows, one selected inspector and zero graph builds. Profile prepares one display record and builds no directory graph. Changing the preview on the stress fixture took 4–5 ms and left the table mounted. A separate warm stress sample spent about 15 ms in filtering/sorting and 2 ms generating desktop and mobile rows. Avatar markup was under 2 ms in that sample, which had no portrait images. Portrait decode costs were not measured.

**500 rows per page (#808).** Headless Edge on Windows, 1440 px, warm directory on the 6,481-person stress fixture, medians of five runs including forced layout, excluding paint. Scrolling stayed at the display rate at both sizes, with no frame over 33 ms.

| Action | 100 rows | 500 rows |
| --- | ---: | ---: |
| Render or change page | 64 ms | 173 ms |
| Sort | 49 ms | 131 ms |
| Select one row | 8 ms | 5 ms |
| Select all visible | 19 ms | 32 ms |

### Family Tree

Family Tree is the structured relationship view. It uses layout and connector logic to render people, partner groups, parents, children, and family junctions. Card actions open the established person and relationship workflows. The tree and People/Profile views refer to the same underlying records. Tree geometry and relationship constraints are implementation-owned in `src/modules/family-tree/`; do not copy dimensions from the 2026-08 snapshot.

The local ELK provider lays out Vertical and Horizontal views, and one D3 renderer presents the result. Horizontal reflects the native RIGHT geometry at the adapter boundary so ancestors appear to the right. Fixed 400 × 160 Chart-style cards use square portraits and seven progressive detail stages, preserving photos through Thumbnail; hover/focus actions remain available through 30% actual scale, with touch access. See the [progressive detail contract](../openspec/specs/family-tree/spec.md#requirement-progressive-detail). Visual occurrences share canonical records; navigation distinguishes selection from explicit Focus. The viewport uses actual scale and full-scene Fit. The canvas offers Retry when layout fails. See the [Family Tree specification](../openspec/specs/family-tree/spec.md) and [source map](source-map.md#family-tree-layout).

Tree Settings separates Visibility, Coloring and Palette into a single staged form with a persistent Apply/Cancel footer. Visibility controls the existing projection, including extended family, and allows selecting the canonical project default person independently of the current focus and branch reference; coloring and project-specific light/dark palettes affect presentation only. The compact Visibility and Coloring sections share a responsive three-column form grid and search-only person pickers. Palette shows both Light and Dark swatches in one list with sticky column headings, individual resets and Reset light, Reset dark and Reset all actions; origin information replaces the canvas legend. Display preferences are kept in project-scoped application memory for the session and reset to normalized defaults on reload. A changed default person updates the canonical project through its existing modification path, only on Apply; appearance-only edits repaint the mounted scene without a layout solve. Cancel and dismissal discard the draft. See the [Tree settings](../openspec/specs/family-tree/spec.md) and [card display channels](../openspec/specs/family-tree/spec.md#requirement-project-display-channels) for the behavior contract.

The [Family Tree card palette](../openspec/specs/family-tree/spec.md#requirement-theme-specific-category-tones) uses exact unselected fills across all detail stages, with contrast-aware primary/secondary ink and independently derived outline and connector tones. The initials square is a pale tint of its card with a thin darker line and black letters, by one rule in both themes and also on canvas cards. The [twenty-one editable category bases per theme](../openspec/specs/family-tree/spec.md#requirement-project-display-channels) include eight branch hues with a lighter shade of each for branches 9 to 16, and an independent Reference & descendants category, which also colors direct recorded reference partners without changing genealogy. Valid stored custom palettes remain intact; explicit resets adopt the current defaults. [Geneograph board theme defaults](../openspec/specs/geneograph-board-theme-defaults/spec.md) reuse immutable Tree defaults for inherited gender/neutral person colors, Reference & descendants shape color and manual swatches, preserving authored board paints and excluding automatic ancestry coloring. The application UI palette remains separate (v3.3.0).

The GEDCOM importer builds a detached canonical project before opening Family Tree. Accepted import refinements preserve readable research text, detailed source evidence and original portraits, organize imported photos and notes, normalize place context and enrich missing coordinates asynchronously after commit. See [GEDCOM import](../openspec/specs/gedcom-import/spec.md) and [Places geocoding](../openspec/specs/places/spec.md#requirement-silent-fallback-and-normalized-results). GEDCOM export and round-trip interchange remain outside the import scope.

The Tree and Geneograph share scene-presentation primitives while retaining separate runtime, camera and domain ownership. Tree retains D3/DOM/SVG/CSS and compatible completed layout geometry across same-project module navigation. Geneograph uses PixiJS WebGL2 as its unified interactive viewport renderer with transient native DOM/SVG overlays for pinned selection/editing/crop/accessibility controls and availability status banners; the legacy interactive HTML/SVG viewport fallback and temporary Canvas2D viewport painter are retired. See the [shared scene specification](../openspec/specs/shared-scene-presentation/spec.md).

## 7. Geneograph

### Board workspace

The interface calls a Geneograph document a **canvas** (Russian: холст) everywhere; code, data and this guide call the same record a board.

Geneograph has a board collection and editor. Boards support free-form placement, pan and zoom, selection and multi-selection, resizing, layering, grouping via panels, an inspector, and undo/redo for editor operations. Supported board objects include person cards, images, places, sticky notes, text, shapes, drawings, panels, and connections. A board may reference project entities or contain board-local content. The editor is a research composition surface, not a substitute for the structured Family Tree. A connection line has the layer of the card it is listed under in the canvas items: it is drawn over the shapes, text, notes, images and drawings on lower layers and under everything else except panels. `geneoRaisedLines` in `geneograph-canvas-render.js` owns this order for the canvas, clicks, exports and previews (#1090).

The toolbar has four steady groups: history; modes (Select, Pan, Draw and Connect, always icons in one tray, so switching tools never moves the toolbar); objects that add project records (Person, Place, Image and Note, with labels while there is room); and layout (Text, Panel and Shapes, always icons). Sync and Export sit on the right with an outline, as the actions that open dialogs; Sync's count becomes a badge without its label. Every toolbar button has a tooltip. When the tools do not fit, labels drop first (objects, then Sync and Export), then layout, Export, objects, Sync and history move into More, in that order; More lists them under the same group headings. Split tools work the same at every width. Connect, Draw, and Shapes can show short creation-setting strips under the toolbar. A strip changes subsequent creations on the current board; it does not rewrite existing objects or Canvas defaults. Its temporary state resets on board switch or reload.

### Person cards and board-person data

Person cards have four styles: Standard, Compact, Chart, and Portrait. Chart is the default, with a 400 × 160 reference size. It shares Family Tree's date composition, semantic detail stages and text hierarchy, with a 112-unit default portrait (126 at Thumbnail). The identity block and photo are centered together on the card, without reserving action space. Person-card pointer actions appear on selected-card hover, with keyboard focus and touch selection access. Chart keeps edit and add-relative actions inside at every stage, on the side opposite the visible portrait (right by default). These overlays reserve horizontal text space only for individual intersecting rows while visible; unaffected upper rows keep their full width and anchor. The shared name-fitting rules wrap text without changing the block's vertical center or portrait geometry. Styles have separate formatting and displayed-information choices. Standard and Chart support left/right photo placement; Compact has no photo on the card; Portrait is photo-first. Board defaults and individual overrides govern appearance and layout. Gender-color application in the card inspector is a one-time snapshot of the relevant board palette, not a permanent lock to that palette. Reset clears resettable overrides while preserving card style and geometry. A Standard or Chart card showing a photo cannot be resized shorter than the photo and its padding, and grows when a larger photo size no longer fits. **Fit to content** in the inspector can be pressed again after any change: it picks the narrowest width, up to one and a half times the style's default, that keeps the name on its fewest lines without cutting anything short, then the shortest height that shows every row and the whole photo, keeping the card's top-left corner in place.

The board person can use a project photo, a board asset, or a linked Tree-photo fallback; framing is stored as board-person crop data. An avatar choice updates all cards for that board person without changing the Family Tree photo. The card and inspector photo actions lead to the same staged picker/crop flow. Photo visibility on a particular card remains a separate layout toggle.

For card layout, treat style changes as a switch among saved style-specific settings. A Compact card's centered text should not overwrite Standard or Chart alignment. Show only information controls that affect the active style; in a mixed-style selection, expose only settings supported by every selected style. Standard has separate name and life-event alignment controls. Photo alignment applies to Standard and Chart only and is inactive when Photo is hidden, without discarding the chosen side.

### Canvas and object inspectors

With no object selected, the inspector edits Canvas appearance, default card appearance/layout, and default connection appearance. Semantic zoom defaults to enabled and is saved per board; object detail follows projected size, not gesture state, with person stages Full, Short, Compact, Identity, Thumbnail, Label and Marker. Disabling preserves full authored detail at all scales with a performance warning; print and export always retain full detail. See the [semantic zoom contract](../openspec/specs/shared-scene-presentation/spec.md#requirement-geneograph-semantic-zoom-follows-projected-object-size). Canvas background patterns show visual previews in the current background color. Reset beside the background color clears only its override, so it follows the theme again. The dots and grid are drawn in dark or light ink chosen from the background luminance, on the canvas, in the swatches and in exports. The object-highlight filter is view-only. Its choices keep a fixed order in every language: No highlight, then project records (people, linked people, unlinked people, images, places, and notes, meaning sticky notes linked to Notes), then canvas-only objects (text, sticky notes, drawings, shapes, panels). Board card defaults can be neutral or gender-specific and apply to inherited properties; explicit card overrides remain independent.

Selecting one object shows identity controls in the header and relevant content, appearance, layout, and position/size sections. Person Card content has a profile-style hero, Edit, and Family Tree link flow. Images show source details and a replace action; image margins are transparent, and missing sources use a neutral placeholder. Other object types expose their applicable controls. Bulk person-card selection exposes appearance/layout controls with mixed states and a single Reset action; heterogeneous selection is more limited.

The inspector header provides rename, lock/unlock, and hide/show for an individual board object. A person card's Apply gender color command copies the current male, female, or unknown board appearance into editable overrides once. It remains available even if automatic gender coloring is off. The card Reset action clears appearance, formatting, and displayed-information overrides, but preserves style, position, dimensions, and sizing mode. Bulk edits should be one undoable operation and must change only the property the user touched.

### Connections and drawing

Connect can create visual lines and structured Family Tree relationships, with validity checked before committing a genealogical link. Lines, drawings and item outlines share four line styles: solid, dashed, dotted, and alternating short/long dashes. Creation strips, the inspector, bulk editing and canvas defaults use one control for them: the width, then the line style, on one row, with a menu of drawn samples. The Connect strip includes color, width, line style, and visual arrowheads. Board connection defaults (width, line style, color, corner radius and relationship dates) are inherited property by property; a selected connection can override or reset them. Canvas settings have no arrowhead default: arrowheads are chosen in the Connect strip or on a selected visual line. Arrowheads are visual only and are not stored for Family Tree relationships.

A partner line joins the facing sides of its two cards and follows when a card moves to the other side; a line bent by hand keeps the sides it was bent from. An automatic visual line between two top or two bottom sockets runs past the outer card instead of along the card edges. Corner handles on a bent line are diamonds in the resize-handle colors, so they never read as round sockets. Sockets look and respond the same everywhere, sized with the canvas like those of a selected card but never smaller than 10px on screen; below 25% zoom every object's sockets hide together unless the Connect tool is on: a card shows them when selected or pointed at, every card shows them with the Connect tool or "Always show connection points", and a click on one starts a line. With the Connect tool, once a line is started only the points it can end on stay, filled green for a family connection and as a gray ring for a visual line. The in-progress connection preview snaps to a candidate socket or to a point on another line, which a dot marks; a line attached to a line is always visual. Make visual only turns the selected family lines into visual ones without changing how the canvas looks; a partner line takes its lines to children with it. Make family line does the reverse for visual lines between people: the user picks the relationship from a menu, and it is never guessed from the drawing. Relationship tips explain a valid partner, sibling, parent-child, or family-junction outcome; invalid targets show a reason. Empty-canvas right-click or double-click exits Connect mode, while object context menus remain available. Panning remains possible away from sockets.

Shapes and drawings have separate creation-strip settings, copied into new objects rather than saved as Canvas defaults. Inspector settings for an already-created object are independent of the active creation strip.

### Board files and export

`src/modules/geneograph/geneograph-board-files.js` validates and builds editable `.ggboard` JSON and imports it into the current project. Image exports cover the whole visible board, including content outside the editor viewport.

Every export starts from one **Export canvas** dialog (`geneograph-export-dialog.js`, #866): a preview on the left, and the editable file, PNG, SVG and PDF as a list on the right. It opens on the last exported format, PNG the first time. The chosen format is prepared once; the preview shows that file and Export downloads it, so the two cannot differ. One file is prepared at a time, a format the user has left is skipped, and a file prepared before the canvas changed is not downloaded. An empty canvas can still be exported as an editable file. PNG picks a safe bounded resolution and recommends SVG when a large canvas must be scaled down. Standalone SVG uses vector geometry and text, formatted notes included, with embedded raster photos, each stored once however many items show it. All three formats lay out text in Inter, the font of the canvas cards and plain notes (`geneograph-export-fonts.js`), and SVG embeds the characters it uses. Formatted notes on the live canvas are laid out the same way and drawn in the board fonts (#1078), so their lines wrap as in exports. Item shadows are the same four layers that the canvas paints. A **Background pattern** option for PNG, PDF and SVG adds the canvas's dots or grid; it is off by default, kept until the page reloads, and hidden when the canvas has no pattern. PNG and SVG of canvases with more than 250 items or 500 lines draw cards, shapes and photos directly, but notes, places and group titles still use their full layout, so text sizes and formatting match smaller canvases.

PDF (`geneograph-export-pdf.js`) converts the same scene with jsPDF and svg2pdf.js, loaded on first use. It always draws full cards. The canvas is stored once as a drawing, and each page option (Canvas size, Fit to one page, Split into pages; A4, A3, Letter; automatic, portrait or landscape) only places it on pages, so changing an option does not convert the canvas again. Split pages share a 1 cm strip and carry their row and column in the margin. Links in notes stay clickable. Text keeps every line's laid-out position and width; text in scripts Inter lacks is placed as a picture, and the dialog says so. The dialog also says when one page would print unreadably small text, and when a canvas must be scaled down to the 200-inch PDF page limit.

## 8. Albums and Archive

**Albums** organizes project photographs, album membership, associations to people and places, metadata, and primary portraits. It includes library and detail views, batch selection, photo/album workflows, and browser-local upload interactions. These update the prototype state; there is no durable media backend.

Albums Grid and List use bounded, display-sized derivatives from the same runtime as Archive Icons and filmstrip. Compatible photo selection, favorites and inspector changes retain existing results and previews. Viewers and face-area editing continue to use originals. See the [shared media previews spec](../openspec/specs/media-previews/spec.md) for ownership and budgets.

**Archive** organizes files, folders, sources, and linked research records. Browser-local document import supports PNG, JPEG, WebP, TXT, CSV, PDF, and DOCX, up to 20 MB each; imported file contents are available until reload. The document viewer has preview and download paths, using bundled parsing/sanitization libraries where needed. This is more than a visual mock, but it is not persistent document storage, OCR processing, or a production source-citation service. Record metadata and browser-local binary lifetime must be described separately.

## 9. Notes and Places

**Notes** supports project research notes and editor interactions, including links to relevant records. Quill supplies rich-text editing. The prototype should preserve safe rendering and distinguish note content from UI labels.

**Places** provides project place records and map-oriented browsing/search. Map tiles and geographic search depend on the configured provider and network, so map-unavailable states must not block non-map choices. The Geneograph Add/Change Place modal combines project places, map results, and a board-only option in one results list. Selecting a map result adds a project Place; choosing board-only does not. Merely typing a query never creates a place.

**Places map navigation:** Single-click a place in the Countries sidebar to select it; double-click to switch to map view (if needed) and center its marker within the unobscured viewport. Creating or repositioning a place with valid coordinates in the Places editor centers that marker after the map has reloaded, including while MapLibre is still initializing. Map loading/error notices are centered within the map panel and use a neutral List view escape action. If a place lacks coordinates, keep the manual position-editing path rather than guessing a location. The dark basemap is a locally hosted Liberty-derived MapLibre style; the light basemap remains upstream Liberty, and map colors stay separate from application theme tokens.

### Places map and browser geocoding

MapLibre/OpenFreeMap renders the hosted map; browser-only Geoapify autocomplete falls back to LocationIQ when primary results are unavailable or unusable. User-cancelled searches do not launch fallback requests. Maintain keyboard access, attribution, useful error and empty states, and project-place/manual entry without external providers. Autocomplete is not historical evidence; typing alone never creates a Place record.

Operational request behavior, credentials, restrictions, provider limits, cancellation and hosted QA belong in [browser geocoder setup](browser-geocoder-setup.md). Settlement-only filtering and manual-entry safeguards are defined in the [Places specification](../openspec/specs/places/spec.md#requirement-external-results-represent-inhabited-settlements); hosted-provider verification follows the operational guide.

### Basemap ownership and maintenance

The hosted Places map uses OpenFreeMap Liberty in light mode and `src/assets/map-styles/liberty-dark.json` in dark mode, selected by `src/core/runtime-config.js`. Map colors are independent from GeneoGraph UI palette tokens. Style provenance, attribution, paint choices and visual approval requirements are in [map-style maintenance](map-style-maintenance.md).

## 10. Publish and other unfinished capabilities

Publish is an empty, disabled placeholder kept so the module can be built later. `src/modules/publish/publish.js` contains only `renderPublish()`, which shows a "coming later" page. It is not in the active module navigation, and `src/index.html` does not load it (see `core/runtime-config.js` to switch it on). There is no wizard, draft record or output. Do not list Publish as a working top-level module or mistake Geneograph PNG export for a general Publish pipeline.

Other important boundaries:

- No durable project database, account authentication, permissions, or collaborative synchronization.
- GEDCOM import supports a selected set of 5.5 and 5.5.1 genealogy records. Export and round-trip interchange remain outside the prototype.
- MyHeritage exports may supply redundant portrait files without a parent-photo reference, or coordinates that do not align with the staged image. Import consolidates only verified matches; otherwise a separate portrait is intentionally retained to preserve the selected portrait. See [GEDCOM portrait matching limitations](../openspec/specs/gedcom-import/spec.md#requirement-verify-myheritage-portraits-without-parent-identity).
- No production upload/storage service for photos and archive files.
- No general server-side map/geocoding authority; map rendering and geocoding rely on browser configuration and external providers; there is no private geocoding proxy.
- A local undo stack and a downloaded board file do not constitute project-wide persistence or backup.

### Capability and lifetime matrix

| Workflow | Current result | Persistence boundary |
| --- | --- | --- |
| Create a blank project or edit sample records | Changes the browser's in-memory project graph; a new project opens in Family Tree | Reload restores the seeded state. |
| Import GEDCOM | Parses and validates GEDCOM 5.5 and 5.5.1 locally, in UTF-8 or Windows-1251 | Commits supported genealogy as a separate session project and reports skipped data. |
| Edit a Geneograph board | Interactive objects, settings, and undo/redo | Current session unless an editable board file is downloaded. |
| Export/import a Geneograph `.ggboard` | Real validated board JSON download and current-project import | Explicit file transfer, not automatic save. |
| Export Geneograph PNG, SVG or PDF | Real browser-side download | Static image only; it is not an editable board. |
| Add a browser-local Archive document | Real local preview/download path for supported formats | Imported contents are lost on reload. |
| Use Places map / autocomplete | OpenFreeMap map tiles plus Geoapify / LocationIQ browser search on a hosted origin | No durable search cache; availability depends on external providers, allowed referrers and connectivity. Manual place entry remains usable without them. |

## 11. Responsive design and accessibility

The workspace spans desktop and narrow layouts, which change at the [shared breakpoints](code-style.md#css-and-localization). Toolbars may overflow, inspectors compress, and long modal result lists should retain reachable actions. On phones, creation strips remain one horizontally scrollable row. Use flexible columns for inspector fields, avoid clipping translated labels, and keep touch targets usable without overlapping canvas controls.

Semantic buttons, labeled icon actions, focus indicators, accessible names, selected/pressed states, Escape dismissal, and focus return are part of the interaction contract. Native button rows are preferred for searchable modal choices. Hover-only affordances need a keyboard and touch path. Canvas operations and visual connection feedback must not steal socket clicks or prevent pan. Respect reduced-motion behavior where provided. English and Russian both need layout and keyboard checks.

### Verification map

| Change area | Minimum checks |
| --- | --- |
| Shared person or relationship data | People, Profile, Family Tree, Geneograph link resolution, and project scoping. |
| Geneograph card presentation | Four styles, long names and dates, photo/initials/Photo off, inherited versus custom appearance, minimum and enlarged sizes. |
| Board interaction | Pan/zoom, selection, touch and keyboard controls, inspector, bulk mixed states, undo/redo, board switch. |
| Connections | Valid/invalid relationship targets, visual lines, all patterns, arrowheads, route editing, hover/focus feedback, right-click exit. |
| Media and files | Missing assets, local upload lifetime, board import/export, Archive preview/download, Cancel and reload. |
| Localization and responsiveness | English/Russian copy, translated label fit, 320px phone through desktop, focus order, open menus and modals. |
| Places geocoding | Manual Geoapify primary and LocationIQ fallback; automatic import single-provider recall-first matching, provisional diagnostics, verified-only merge, cancellation, stale results, attribution, credentials absent, quota/429, hosted referrers, offline/local-server manual entry. |

Use the verification map to choose risk-justified browser checks. Local Codex may run them without case-by-case approval under AGENTS.md. Inspect the console and exercise the affected workflow in English and Russian where relevant.

## 12. Engineering guidance

Follow [code style](code-style.md) for coding conventions and [AGENTS.md](../AGENTS.md) for workflow, permissions and verification gates.

### OpenSpec adoption

OpenSpec is initialized here with Codex integration. Keep its config short and write focused change artifacts rather than copying this guide into every proposal. Current code and validated behavior remain the source of truth when older prose disagrees. Archive a change only after its implementation and checks are complete; the resulting specs should describe shipped prototype behavior, not aspirations. See `AGENTS.md` for the handoff convention.

1. Start at `src/index.html` and follow its load order. Change stylesheet/script order only after checking global dependencies and the actual CSS cascade.
2. Search targeted functions/selectors in the relevant feature file; several files are too large to inspect wholesale. Keep edits near the owning renderer and event bindings.
3. Reuse design tokens, icons, localized strings, shared media and paint controls, and established modal/inspector patterns.
4. Keep project IDs, board assets, person references, and per-property default/override semantics intact. A view-only choice should not mutate saved records.
5. Validate transitions, not only appearance: selection, Cancel, undo/redo, reload, import/export, missing assets, external-service failures, and mixed bulk values.
6. Verify by regression risk, including browser and console checks for interactive changes. Local workspace agents may inspect Git and fetch only as authorized by [AGENTS.md](../AGENTS.md); other Git mutations remain founder-owned. Connected GitHub PR agents follow their separate workflow. For structural changes, exercise the affected workflow at desktop and phone widths when browser tooling is available.

### Repository footprint and deployment safety

The prototype should not accumulate permanent scripts, test harnesses, or tooling for one-off investigations. Keep temporary checks in ignored `tests/temp/` and outside the final PR unless they provide clear lasting regression protection; preserve existing valuable coverage for data integrity and recurring failures. Scope verification to the actual risk, report untested behavior, and keep unrelated cleanup separate.

For Family Tree changes, retain the repeatable Node regressions in `tests/family-tree/` and use a disposable browser session for integration checks that require live rendering. In particular, verify focus preparation and fresh resource counts after edits, off-tree focus and project isolation; portrait crop/rotation, visibility/tier changes, bounded cache and disposal, original-photo editing, and local HTTP(S) rendering; and semantic zoom stage boundaries, localized dates and names, keyboard focus when controls disappear, and portrait continuity without a layout solve. The retired implementation browser harnesses remain available in the repository history if a focused check needs to be reconstructed. Do not run such instrumented checks against a working research session.

Deployment and CI infrastructure are protected: **every change requires explicit founder approval**, including changes made only to run tests. Current Pages publishing, secret injection, and workflow triggers must not be altered as a side effect of product work. The detailed agent rules and PR cleanup gate are in `AGENTS.md`.

### CSS ownership

CSS ownership is established, but legacy overrides remain (see [review findings](code-review/findings-register.md)). Edit styles in the owning `src/modules/<feature>/` or `src/shared/` stylesheet; shared tokens live in `src/core/foundation.css`, and shared picker controls in `src/shared/resource-picker.css`. Reconcile existing declarations directly instead of adding a trailing override or unnecessary `!important`. Check the load order in `src/index.html` when changing the cascade.

For shared or responsive changes, check the affected modules in English and Russian at desktop and phone widths, including focus and modal states. Review formatting directly in local Codex or using the branch diff in GitHub chat. Automated checks should target meaningful regressions.

## 13. Production direction

The prototype is a substantial interaction reference, not a deployable production architecture. A product implementation should first define durable project-scoped schemas and stable identifiers, then extract and test pure relationship, date, place, board-validation, and appearance-resolution logic. Add persistence, authenticated access, media/document storage, and reliable import/export around those contracts. Implement GEDCOM and publication generation as separately verified pipelines. Keep English/Russian localization and accessible keyboard/touch operation as release criteria, not later polish.

Technology choices for a production client, backend, or database are not decided by this prototype. The old document's single-file extraction plan and prescribed stack have been superseded by the current multi-file static application; future architecture should be chosen against actual data and service requirements.
