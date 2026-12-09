# Code and repository structure review after #309 - 2026-12-09

This review covers the whole codebase and repository after the #309 refactoring. It lists every task to finish before the code and repository structure meet the project's standards: simplicity first, one owner per mechanism, maintained checks and verified findings.

Each task is drafted as a paste-ready GitHub issue. This document records findings and proposals only. It authorizes no implementation.

| Field | Value |
| --- | --- |
| Date | 2026-12-09 |
| Agent | Local workspace agent |
| Base | `054697f` on `default` |
| Method | Static measurement of `src/` and `tests/`, the findings register, the roadmap, the OpenSpec state and the build output. Disposable scripts in `tests/temp/` measured top-level functions with brace matching, counted references to every top-level function and CSS class across `src/`, and listed `!important` declarations. |
| Out of scope | Removing the 6,481-person stress fixture is deferred by the founder until user testing is near (see [removal guide](../../family-tree-stress-test.md)). Product behavior changes. |

## Measurements

| Measure | Value |
| --- | --- |
| Runtime source | 260 tracked files in `src/`. JS 170k lines, CSS 39k lines. 176 classic scripts and 37 stylesheets in `src/index.html`. |
| Global scope | 3,603 top-level functions and 465 top-level `let`/`const`/`var` declarations share one global scope. `tests/shared/test-global-load-contract.cjs` guards their order. |
| Files over 3,000 lines | 6 JS: `shared-actions.js` 4,179, `geneograph-pixi.js` 3,681, `archive-library.js` 3,523, `notes/browser.js` 3,431, `archive-link-dialogs.js` 3,173, `entity-link-pickers.js` 3,072. 5 CSS: `foundation.css` 6,100, `places/main.css` 4,698, `relationship-forms.css` 3,645, `notes/browser-editor.css` 3,367, `geneograph/canvas.css` 3,089. |
| Files over 2,000 lines | 23 JS, 6 CSS. |
| Functions over 300 lines | 38 in total (141 are over 150): Geneograph 8, Archive 5, shared 5, Albums 4, Family Tree 4, Notes 4, Places 3, core 2, product tour 2, People 1. See the table below. |
| Unused functions | 13 top-level functions are referenced only where they are defined (see issue 4). Another 9 are used only by tests. |
| Unused CSS classes | 177 class names in module and shared stylesheets have no JS or HTML consumer, after allowing for dynamic `prefix-${…}` names. The most are in `relationship-forms.css` (35), `notes/browser-editor.css` (24), `geneograph-tree-review.css` (17), `places/main.css` (16), `albums/tagging-dialogs.css` (13), `albums/inspector.css` (13), `resource-picker.css` (11) and `archive/dialogs.css` (11). These are candidates only: confirm each with a consumer scan. |
| `!important` | `foundation.css` has 36, all accepted or documented (CR-008). Module stylesheets have 41, of which about 30 are undocumented. Most are in `geneograph/canvas.css` (9), `module-filters.css` (6), `relationship-forms.css` (5), `photo-workspace.css` (4) and `product-tour.css` (3). |
| Findings register | 49 fixed-pending-verification (1 critical, 12 major). 1 deferred (CR-044). 7 verified. |
| OpenSpec | 20 specs. 2 fail `openspec validate --strict --specs` on warnings only, because their requirement text is over 500 characters: `gedcom-import` and `shared-scene-presentation`. 1 active change, `localization-foundations`, waits on the founder EN/RU QA in #689. |
| Tests | 94 maintained `.cjs` files, which include 86 `test-*` suites and 2 `check-*` scripts. `npm test` exits with an error, and the full suite only runs through an ignored disposable script. |
| Build | `bin/app.js` is a 10.2 MB unminified concatenation with no source map. It includes the 2.8 MB Whiskerfield board asset and the 1.0 MB stress fixture data. |

### Functions over 300 lines

| Lines | Function | File |
| ---: | --- | --- |
| 1,507 | `bindArchiveControls` | `modules/archive/archive-controls.js` |
| 1,363 | `validateSampleData` | `core/validation.js` |
| 1,267 | `solveElkTree` | `modules/family-tree/tree-elk-model.js` |
| 1,187 | `bindGeneographEditor` | `modules/geneograph/geneograph-controls.js` |
| 864 | `bindGeneographPersonCardControls` | `modules/geneograph/geneograph-person-controls.js` |
| 863 | `geneoTreeImportPreview` | `modules/geneograph/geneograph-tree-review-model.js` |
| 857 | `openNoteCollectionsModal` | `modules/notes/collections-links.js` |
| 847 | `openPlacesRouteMenu` | `modules/places/route-picker.js` |
| 697 | `openGeneographPlaceModal` | `modules/geneograph/geneograph-place-picker.js` |
| 684 | `refineElkTreeCentering` | `modules/family-tree/tree-elk-model.js` |
| 596 | `bindNoteEditorControls` | `modules/notes/editor.js` |
| 571 | `createMediaPreviewRuntime` | `shared/media-previews.js` |
| 562 | `moveGeneographObjectBody` | `modules/geneograph/geneograph-pointer.js` |
| 562 | `validateProjectBoard` | `core/validation.js` |
| 489 | `bindPersonSidebar` | `modules/people/sidebar.js` |
| 473 | `renderArchiveSourceConnectionContent` | `modules/archive/archive-inspector.js` |
| 460 | `renderPlacesInspector` | `modules/places/inspector.js` |
| 443 | `openArchiveCreateFolderModal` | `modules/archive/archive-create-dialogs.js` |
| 434 | `validateSampleGeneographCollections` | `modules/geneograph/geneograph-board-validation.js` |
| 405 | `openAddPhotosModal` | `modules/albums/dialogs.js` |
| 394 | `bindAlbumsDetailControls` | `modules/albums/controls.js` |
| 388 | `bindPlaceComboboxes` | `shared/date-and-place-fields.js` |
| 366 | `buildSampleEvents` | `shared/tree-seed-model.js` |
| 362 | `geneoTourPosition` | `features/product-tour/product-tour.js` |
| 352 | `geneoTourOpenPreview` | `features/product-tour/product-tour.js` |
| 351 | `evaluateFamilyInsightRules` | `shared/project-insights.js` |
| 342 | `initializeNotesRichTextEditorWithDiagnosticsBody` | `modules/notes/notes-model.js` |
| 341 | `openArchiveItemActionsPopover` | `modules/archive/archive-link-dialogs.js` |
| 340 | `renderNoteLinkedRecordRows` | `modules/notes/browser.js` |
| 338 | `geneoPresentSceneVisibilityBody` | `modules/geneograph/geneograph-scene.js` |

Eight more functions are between 300 and 338 lines.

## Conclusions

1. **Biggest structural debt: long functions.** The file splits in #695–#697 made files navigable. The remaining debt is long event binders, dialog builders and model solvers. A 1,500-line binder holds dozens of closures over shared local state. That makes ownership and testing hard, whatever file it lives in.
2. **Checks are not maintained.** There is no maintained command that runs the full suite, and the `check-*` scripts are outside the disposable runner. This is the cheapest gap with the most benefit.
3. **Most findings are unverified.** 49 fixes wait for independent verification, and the register cannot close without that.
4. **Small amount of dead code and CSS.** 13 functions and about 177 CSS class names remain unused after #698. Some undocumented `!important` remains in module stylesheets.
5. **Build output needs founder approval to change.** A minified app bundle with a source map would shrink the download. That is a build and publish change, so it needs separate founder approval (AGENTS.md section 7).
6. **The shared global scope is the architectural limit.** The load-contract test guards it, which is enough for now. The founder decided to keep the static classic-script architecture (see Disposition).

## Proposed issues

The order is chosen so that each issue makes the next one cheaper and safer. Issues 1–4 are quick wins with low risk. Issues 5–9 can run in parallel once issue 1 exists. Issues 10 and 11 need the most evidence.

Size: **S** is under a day of agent work, **M** is one to three days, **L** is more than three days. Risk follows the AGENTS.md section 6 levels.

---

### 1. Add a maintained test command

**Size / risk:** S / low. **Needs founder authorization** for permanent tooling (AGENTS.md section 4). It changes no CI.

**Goal:** `npm test` runs every maintained check, so agents and the founder use one command instead of disposable runners.

**Scope**
- [ ] Add a small Node runner under `scripts/` that finds `tests/**/test-*.cjs` and the `check-*.cjs` scripts, excluding `tests/temp/`. It runs each one, prints failures with their tail and exits non-zero on failure. No new dependencies.
- [ ] Point `npm test` at it. Optionally add a filter argument, for example `npm test -- geneograph`.
- [ ] Update `tests/README.md` (test selection and agent verification protocol) and `README.md`.

**Acceptance**
- [ ] `npm test` passes on `default` and reports 88 scripts (86 suites and 2 checks).
- [ ] A deliberately failing suite makes the command exit non-zero.
- [ ] No CI or deploy workflow changes.

---

### 2. Verify the 49 fixed-pending-verification findings

**Size / risk:** M / none (review only). An independent reviewer runs it, not the fixing agent ([review charter](../README.md)).

**Goal:** close the register by confirming every reported fix against its acceptance checks.

**Scope**
- [ ] For each fixed-pending-verification entry, critical and major first, check the fix evidence and run the listed checks. Set `verified`, or reopen it with a reason.
- [ ] Priority entries:
  - CR-049 (critical).
  - CR-013, CR-038, CR-039 and CR-045–CR-051.
  - CR-055, CR-057 and CR-058.
- [ ] Decide CR-044, the deferred IME composition finding: fix it, accept it, or withdraw it.
- [ ] Refresh the register's unresolved counts and the roadmap status.

**Acceptance**
- [ ] No fixed-pending-verification entry is left without a dated verification note or a reason it was reopened.
- [ ] CR-044 has a decision.

---

### 3. Make OpenSpec pass strict validation

**Size / risk:** S / low (docs and specs only).

**Goal:** `openspec validate --strict --specs` passes, so failures stand out again.

**Scope**
- [ ] Split the over-long requirements in `openspec/specs/gedcom-import/spec.md` (requirement 1) and `openspec/specs/shared-scene-presentation/spec.md` (requirement 2). Each requirement should state one behavior, with edge cases moved into scenarios. Do not change the behavior they describe.
- [ ] After the founder accepts the EN/RU QA in #689, complete and archive the active `localization-foundations` change.

**Acceptance**
- [ ] Strict validation reports 20 of 20 passing.
- [ ] No active change is left without an owner.

---

### 4. Remove unused functions

**Size / risk:** S / low.

**Goal:** delete top-level functions that nothing calls.

**Scope**
- [ ] Confirm each function has no consumer: search for dynamic use, the tour, tests and seeds. Then delete it or justify keeping it:
  - `i18nFormatDate` (`localization/i18n.js`)
  - `renderArchiveMobileLocation` (`archive-library.js`)
  - `removeSourceLinksForTarget` (`archive-sources.js`)
  - `geneoReviewRail` (`geneograph-tree-import.js`)
  - `noteExternalEntityCount` (`notes-model.js`)
  - `disposeElkLayoutService` (`elk-layout-service.js`)
  - `sharedFilterYearMatches` (`filter-fields.js`)
  - `addPhotosToAlbums` (`media-and-album-model.js`)
  - `collectNameAffixValue` (`person-name-helpers.js`)
  - `getPartners` and `personRelationshipLabel` (`shared/relationships.js`)
  - `rpCreatePlaceOwnerContext` and `rpOpenManagePlaces` (`resource-picker-records.js`)
- [ ] Review the 9 functions used only by tests. Keep a function only if it is a deliberate test seam.

**Acceptance**
- [ ] The global load contract, the build and the full suite pass.
- [ ] No runtime reference errors in a browser smoke check of each module.

---

### 5. Clean up unused CSS and module `!important`

**Size / risk:** M / medium (shared styles). Needs founder visual QA in both themes.

**Goal:** apply the #698 method to the module stylesheets.

**Scope**
- [ ] Remove class selectors that no JS, HTML or JSON consumer uses. There are 177 candidate class names, starting with `relationship-forms.css` (35), `notes/browser-editor.css` (24), `geneograph-tree-review.css` (17) and `places/main.css` (16).
- [ ] For the 41 module `!important` declarations, remove any that the cascade already decides, using a competing-rule audit in load order. Document the rest in [code style](../../code-style.md#css-and-localization) next to the CR-008 exception. Do not do a blanket removal.
- [ ] Move rules that sit in another module's stylesheet to their owner.

**Acceptance**
- [ ] Computed styles are identical before and after for every element: all modules, sections and details drawers, key dialogs, light and dark, at 1440, 1024 and 390 px. Same harness as #698.
- [ ] Founder visual QA passes in both themes.
- [ ] The CR-008 register entry is updated.

---

### 6. Split oversized event binders into action handlers

**Size / risk:** L (one sub-issue per binder) / medium (interactions).

**Goal:** replace single 400–1,500-line `bind*` functions with an action table and small named handlers. Each handler should take its dependencies explicitly instead of sharing a large closure.

**Scope**, in order of size:
- [ ] `bindArchiveControls` (1,507 lines)
- [ ] `bindGeneographEditor` (1,187)
- [ ] `bindGeneographPersonCardControls` (864)
- [ ] `bindNoteEditorControls` (596)
- [ ] `bindPersonSidebar` (489)
- [ ] `bindAlbumsDetailControls` (394)
- [ ] `bindPlaceComboboxes` (388)

For each one:
- Inventory the listeners, their selectors and the shared local state.
- Choose a delegated handler or a per-element binding, keeping event order, `preventDefault` and propagation unchanged.
- Name the per-render state object that replaces the shared closures.

**Acceptance**
- [ ] Each binder is under 150 lines. Handlers are named, top-level and owned by the module.
- [ ] Before/after browser checks cover every action of the module, keyboard included, plus the existing keyboard and interaction suites. No listener leaks across rerenders: measure the listener counts.

---

### 7. Split oversized dialog and popover builders

**Size / risk:** M per dialog / medium.

**Goal:** separate markup, state and binding in the large `open*Modal` and `open*Popover` functions, as #695 did for the GEDCOM dialog.

**Scope**
- [ ] `openNoteCollectionsModal` (857 lines)
- [ ] `openPlacesRouteMenu` (847)
- [ ] `openGeneographPlaceModal` (697)
- [ ] `openArchiveCreateFolderModal` (443)
- [ ] `openAddPhotosModal` (405)
- [ ] `openArchiveItemActionsPopover` (341)

**Acceptance**
- [ ] Each opener is a short orchestrator over `*Markup`, `*State` and `bind*` helpers.
- [ ] A/B browser checks of each dialog's states (initial, search, selection, validation error, cancel and apply) give identical DOM and records.

---

### 8. Split the remaining files over 3,000 lines by owner (closed; `shared-actions.js` split moved to #708)

**Size / risk:** M per file / low to medium. Use the #696 method: contiguous splits at declaration boundaries, an unchanged concatenation, a load-time statement check, and a test helper that maps the former file name.

**Scope**
- [ ] `shared/shared-actions.js` (4,179 lines). Split project CRUD and continuation, covers, anchored menus and sheets, modals and toasts. The source map already names these owners.
- [ ] `archive-library.js` (3,523) and `archive-link-dialogs.js` (3,173).
- [ ] `notes/browser.js` (3,431).
- [ ] `shared/entity-link-pickers.js` (3,072).
- [ ] `geneograph-pixi.js` (3,681). Split only along renderer, texture and hit-test lines, with performance checks before and after.

**Acceptance**
- [ ] The code is byte-identical apart from file headers, and `src/index.html` keeps the order.
- [ ] The global load contract, the build and the full suite pass. The source map is updated.

---

### 9. Break up project and board validation

**Size / risk:** M / high (it guards imports and canonical data).

**Goal:** split `validateSampleData` (1,363 lines), `validateProjectBoard` (562) and `validateSampleGeneographCollections` (434) into one function per collection or rule group. Each returns errors in today's order and wording.

**Scope**
- [ ] Use a validation context (indexes and the error sink) and one checker per collection: projects, people, families, events, places, sources, media, notes, boards and links. Validation keeps calling `shared/parentage-rules.js` (#697).
- [ ] Record the validation output for the sample data, the stress fixture, the 483 GEDCOM golden cases and a set of hand-built invalid projects and boards before the change. Compare it afterwards.

**Acceptance**
- [ ] The golden validation output is byte-identical, including the error order.
- [ ] Every function is under 200 lines.
- [ ] The project data contract test and the GEDCOM checks pass.

---

### 10. Stage the Tree ELK solver and the Geneograph tree-import preview

**Size / risk:** L / high (layout output).

**Goal:** make `solveElkTree` (1,267 lines), `refineElkTreeCentering` (684) and `geneoTreeImportPreview` (863) readable as named stages, as the GEDCOM mapper became in #695.

**Scope**
- [ ] Pick the stage boundaries from each function's phases, for example: graph build, rails, collateral, centering passes and compaction.
- [ ] Record coordinate goldens for the tree cases in `tests/family-tree/tree-cases.cjs`, the Whiskerfield sample and the stress fixture. Do the same for the import preview output.

**Acceptance**
- [ ] Layout coordinates and preview models are identical, at the same tolerance as the existing ELK tests.
- [ ] Tree performance matches before and after, measured with `test-tree-performance.cjs` and a browser cold/warm run.

---

### 11. Design the move away from one global script scope (closed by founder decision)

**Size / risk:** L design only / high if implemented. This issue covers design only, and implementation needs a separate founder decision.

**Goal:** decide whether and how 176 classic scripts (3,603 functions and 465 variables in one global scope) move to explicit module boundaries. The Rollup build already exists.

**Scope**
- [ ] Compare three options with measured costs: staying as is with the load contract; per-module IIFE namespaces that export an explicit API; and ES modules bundled by Rollup.
- [ ] Inventory the cross-module globals. That is, the functions one module calls from another, which mark the real API surface.
- [ ] Propose a pilot module and how test loaders (`vm` contexts) would change.

**Acceptance**
- [ ] An OpenSpec design with the trade-offs, migration order, test impact and rollback, ready for a founder decision. No runtime change.

---

### 12. Minify the app bundle and add a source map

**Size / risk:** S / medium. **This changes the build and publish output, so it needs separate founder approval** (AGENTS.md section 7).

**Goal:** `bin/app.js` is 10.2 MB unminified with no source map. Minify it as `vendor.bundle.js` already is and emit a source map. Consider loading the 2.8 MB Whiskerfield board asset and the stress data as separate scripts so they cache independently.

**Acceptance**
- [ ] Bundle sizes are measured before and after.
- [ ] Startup is measured cold and warm in the browser.
- [ ] Diagnostics stack traces resolve through the source map.
- [ ] Local and hosted Pages builds still work.

## Disposition (2026-12-09)

The founder filed issues 1–12 as #702–#713 under the parent #701, in the same order.

After the independent #309 workflow review, which recorded the founder's decision to keep the static classic-script architecture and avoid size-driven splits, the founder approved these changes:

- **Closed:** issue 11 (#712, global scope design).
- **Moved and closed:** from issue 8 (#709), only the `shared/shared-actions.js` split by owner moved to issue 7 (#708), because it is ownership work. The size-only splits of the Pixi, Archive, Notes browser and link picker files were dropped, and #709 was closed.
- **Kept:** the long-function work in issues 6, 7, 9 and 10 (#707, #708, #710, #711).

The workflow review added four issues under #701:

- #714 Deploy on translation catalog changes. The deploy `paths` filter omits `locales/**`. This is a CI change and needs separate founder approval.
- #715 Read-only PR validation. This is a CI change, depends on #702 and needs separate founder approval.
- #716 Strengthen the load-order and catalog guards: duplicate top-level declarations across classic scripts (none found on `default` today) and literal `i18nT` keys missing from the catalogs.
- #717 Align the Git branching policy with the repository settings. This needs a founder decision first.

Issue 1 (#702) reverses #549's "no custom runner" decision, so it needs explicit approval. Removing the stress fixture remains the founder's decision and has no issue.

## Not proposed

- **Stress fixture removal:** deferred by the founder. Follow the removal guide before open user testing.
- **Renderer and layout speed:** no current measured slowdown. Open a separate issue only with evidence (roadmap item 5).
- **Repository root layout:** it is already conventional. `temp/` and `bin/` are ignored, `build/` holds bundling inputs, `.nvmrc` and `.node-version` agree, and the docs follow the [documentation architecture](../../documentation-architecture.md). No changes are needed.
