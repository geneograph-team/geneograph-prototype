# Module review roadmap

Risk-adjusted review and improvement queue under [#309](https://github.com/geneograph-team/geneograph-prototype/issues/309): simpler code and ownership, proven performance improvements and gradual localization migration. The roadmap sets order and scope; [README.md](README.md) defines the process, [findings-register.md](findings-register.md) holds the live findings, and [reviews/](reviews/) holds dated reports.

| Field | Value |
| --- | --- |
| Created | 2026-12-03 |
| Owner | Reviewer (independent review role) |
| Measurement head | `4466536` on `default` |
| Baseline report | [2026-12-03 standards review](reviews/2026-12-03-baseline.md) |
| Status | 2026-12-08: Stages 0–2 accepted. Stage 3 localization migration done: module slices #667–#678, legacy engine retired in #680 and the RU missing-translations audit #699. Close-out #691 reconciles this roadmap, the register and `doc/localization-architecture.md`. 2026-12-09: #692–#698 done, founder accepted the EN/RU QA pass #689, and #309 closed. Follow-up refactoring #701 is closed; the founder accepted final QA on 9 December 2026. All 49 earlier fixed findings were independently verified in #703 at `464d00a`; CR-059 to CR-061 have fixes recorded and await independent verification; CR-044 accepted as wontfix |

This roadmap is a review queue. It does not authorize refactors, file moves, dependency changes or CI changes. A review records findings; the founder prioritizes, and a fixing agent implements.

## How to use it

1. Choose the highest-value bounded scope using the staged roadmap and current evidence, respecting dependencies and founder priorities.
2. Run the [review session protocol](#review-session-protocol) and produce one dated report.
3. Add or update findings in the register and track review, implementation and localization status separately.
4. Record relevant baseline metrics; improvement claims need before/after numbers from the same measurement method.

One session covers one module, or one named sub-area when the module is large. Geneograph, Archive, Shared, Core and Places are split because a single pass over 24,000-48,000 lines is not a review, only a skim.

## Unit of review and unit of refactor

They are not the same, and confusing them is the main way a size-driven cleanup goes wrong:

- **Review scheduling uses files or named sub-areas.** A session must be bounded, and the largest-file entry points are where unreviewed logic concentrates. The file is where you start reading, not what you reorganize.
- **Refactoring uses ownership and responsibility.** A split follows a seam that a module owner can name: parser vs mapper, scene vs editing, list vs detail. A file split is an output of that decision, never the goal.
- **Verify at the module boundary.** Tests are grouped by domain (`tests/<domain>/`), behavior is specified per capability and ownership is recorded per module, so a file extraction is only proven when the module's checks and consumers still hold.
- **Cross-boundary moves need an ownership decision.** Moving code into `shared/`, adding a classic script, or changing load order affects every consumer; it needs `doc/source-map.md` and `src/index.html` proof, not a file-size justification.

Choose by the coupling, not the line count:

| Situation | Better unit |
| --- | --- |
| One file with clear internal seams and few external dependencies | File-first split (for example the mapping stages in `gedcom-import.js`) |
| Several files sharing state, load order or invariants | Module-first review and refactor (Geneograph scene/editor/layout, Tree ELK/viewport) |
| A helper used across many views | Ownership-first in `shared/` after a caller audit; never a drive-by file split |
| One dominant function inside an otherwise coherent file | Function-first extraction; the file stays the container |
| CSS owned by cascade and load order | Ownership-first by stylesheet and order, not by file size |

If no seam exists, record the file as cohesive rather than splitting it. The improvement target is lower change coupling and a smaller public surface, not a higher file count.

## Prioritization model

Prioritize critical correctness, security and data-integrity findings first, then high-value, low-risk work. Consider benefit, effort, regression/verification risk, reach, churn and dependencies; size and complexity are investigation signals only. Avoid speculative refactors and arbitrary code reduction targets. Apply [simplicity-first architecture](../code-style.md#simplicity-first-architecture) to every proposal, including whether to keep existing code.

| Stage | Scope |
| --- | --- |
| 0 - Preparation | Revalidate findings and baseline; restore relevant broken checks; evaluate a lightweight global/load-order guard; verify the i18next runtime/catalog foundation needed for migration; authored-content protection is implemented per owner in later localization slices; Fink is separate #555 work |
| 1 - Quick wins | Verified dead code, unused CSS, stale docs, redundant operations/fallbacks, simple duplication, incorrect diagnostics and straightforward localization |
| 2 - Shared mechanisms | Core/shared ownership, controls, dialogs, pickers, navigation, localization, CSS, media/presentation, state and search/read boundaries |
| 3 - Module refactoring | Bounded ownership slices; simplify responsibilities, state, rendering and localization |
| 4 - Complex improvements | GEDCOM mapper, validation, Geneograph editor/renderer, Family Tree layout, async/resource lifecycles and remaining measured bottlenecks |
| 5 - Integrated closeout | Retire obsolete localization engine, reconcile docs/specs, run maintained regressions and relevant matched performance comparisons, disposition findings and obtain founder acceptance |

Stages guide implementation priority, not a requirement to stop independent safe work. Review assignments remain read-only; implementation requires separate authorization. The module waves below are coverage groups and review leads, not execution stages. All suggested decompositions, measurements and checks must be justified by current evidence; no mandatory finding, extraction, new test or performance run based solely on a metric.

## Localization migration

[#555](https://github.com/geneograph-team/geneograph-prototype/issues/555) owns the i18next foundation and Fink pilot. Assess every audited file or module for UI strings, messages, errors, tooltips, accessible names and legacy translation dependencies. Once the foundation is ready, migrate the owned UI in the corresponding authorized implementation slice; keep EN/RU parity, review translations in Fink/GitHub, prevent legacy retranslation and remove rules only after checking remaining consumers. Follow the [project-content boundary](../code-style.md#css-and-localization), including Family Tree cards and Geneograph objects. Pure algorithms/data files without messages are not applicable. Record complete, partial, or not applicable per owner; any deferral needs an explicit owner and follow-up. Module completion requires migration or founder-approved deferral; integrated closeout verifies legacy-engine retirement.

**Simplification gate per slice.** Before a slice closes: callers use semantic keys directly (no English-text→key maps or double interpolation); sample values go through the provenance owner in `src/localization/sample-provenance.js`, never value translation; migrated owners drop `typeof` guards for functions that load earlier; partial-load tests install the real adapter with `tests/shared/i18n-test-context.cjs` instead of stubs; and the report gives before/after runtime line counts separately from catalogs, tests and docs.

**Status (2026-12-08): done.** Every UI owner uses semantic i18next keys with EN/RU parity, and sample text displays only through the provenance owner in `src/localization/sample-provenance.js` and the shared display owners. The legacy engine (`t`, `translateText`, `RU_UI`/`RU_DATA`, `localizeUI`, the mutation observer and the migration markers) was removed in #680; `src/localization/` now holds only `i18n.js` and `sample-provenance.js`. Per-owner status is in the [migration ledger](../localization-architecture.md#5-migration-ledger--rollback-boundary). Publish stays deferred until it is reactivated; the Fink pilot was accepted under #679 and #555, with additional round-trip and test PR checks waived.

## Historical largest-file review leads (2026-12-06)

The former largest-file track is superseded by the staged risk-adjusted roadmap. Preserve its leads and completed GEDCOM review without treating size as an instruction to split.

| File or cluster | Historical status |
| --- | --- |
| [gedcom-import.js](reviews/2026-12-06-gedcom-import.md) | Reviewed 2026-12-06, 78/100, CR-013 to CR-016 |
| `validation.js`, `shared-actions.js`, `archive-library.js` + `archive-link-dialogs.js` | Queued review leads |
| `relationship-editor.js`, `product-tour.js`, `places/directory.js`, `project-insights.js` | Queued review leads; preserve parentage invariants |
| Geneograph cluster (`editor-core`, `pickers`, `controls`, `tree-review-model`, `pixi`, `sidebar`, `inspector`), `tree-elk-model.js` | Revalidate after recent renderer/layout changes |

Use one bounded file or ownership slice per review. If real seams do not exist, keep the code cohesive.

## Baseline metrics

Measured on `4466536`, before the 2026-12-06 PixiJS-first renderer cutover, so the Geneograph and Family Tree figures are historical and need re-measuring before those reviews. Otherwise: JavaScript and CSS under each directory, excluding generated board and stress-test data; churn counts commits since 2026-10-19 (45 days); function lengths are heuristic brace-balanced blocks, suitable for ranking only.

| Module | Files | Lines | KB | Tests | Commits | Largest file | Longest function |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Geneograph | 31 | 48,024 | 1,858 | 20 | 113 | `geneograph-editor-core.js` 208 KB | `bindGeneographEditor` 1,189 |
| Shared | 30 | 26,903 | 905 | 3 | 134 | `shared-actions.js` 110 KB | `createMediaPreviewRuntime` 573 |
| Archive | 20 | 23,822 | 723 | 4 | 59 | `archive-library.js` 107 KB | `bindArchiveControls` 1,509 |
| Albums | 15 | 17,400 | 537 | 3 | 44 | `photo-actions.js` 88 KB | `openAddToAlbumModal` 1,044 |
| Places | 12 | 16,319 | 522 | 9 | 146 | `directory.js` 97 KB | `openPlacesRouteMenu` 857 |
| People | 14 | 16,126 | 574 | 6 | 93 | `relationship-editor.js` 156 KB | `bindPersonSidebar` 490 |
| Core | 13 | 13,934 | 585 | 8 | 174 | `foundation.css` 150 KB | `validateSampleData` 1,365 |
| Notes | 9 | 13,539 | 350 | 4 | 39 | `browser.js` 85 KB | `openNoteCollectionsModal` 989 |
| Family Tree | 15 | 10,418 | 419 | 22 | 106 | `tree-elk-model.js` 121 KB | `solveElkTree` 1,269 |
| Localization | 9 | 8,687 | 518 | 0 | 138 | `shared-projects.js` 119 KB | `translateDynamicPhrase` 1,463 |
| Projects | 2 | 6,036 | 289 | 6 | 67 | `gedcom-import.js` 221 KB | `mapGedcomImportWithDiagnosticsBody` 1,067 |
| Product tour | 2 | 3,393 | 162 | 0 | 9 | `product-tour.js` 142 KB | below 436 |
| Seed | 8 | 2,016 | 1,139 | 0 | 28 | `family-tree-stress-data.js` 1017 KB | data only |
| Publish | 3 | 1,534 | 59 | 0 | 8 | `publish.js` 35 KB | below 436 |

Repository totals at the same head: 146 reviewed scripts, 4,228 functions, 150 JavaScript files including data assets, 36 stylesheets. The Publish row is historical: since 2026-12-18 the module is a one-script placeholder stub of 23 lines.

## Triage signals

Historical thresholds (400/800-line functions, 100 KB/2,500-line files, and large modules without dedicated tests) may help select review targets. They do not determine severity, justify a split or require a new test. Trace actual cohesion, consumers, protected behavior, existing coverage and verification cost. A second mechanism requires justification against the existing owner.

## Wave 0 - Enablement

| # | Work | Output | Session |
| --- | --- | --- | --- |
| 0.1 | Global-contract guard for classic scripts (CR-009) | Maintained check that fails on duplicate top-level bindings; listed in `tests/README.md` | 0.5 |
| 0.2 | Function and file size measurement script | Same heuristic as this roadmap, runnable for before/after numbers | 0.5 |
| 0.3 | Duplication inventory | Duplicate helpers, repeated markup builders, repeated CSS declarations, with owners | 0.5 |
| 0.4 | Documentation link check | Optional dependency-free checker that prevents CR-004 recurring | 0.5 |

Consider 0.1 first where it reduces actual regression risk; use disposable measurements/inventories unless maintained tooling earns its cost. All four remain proposals until authorized, and none may touch CI or `rollup.config.js` without separate approval.

## Wave 1 - Foundations

The module descriptions in Waves 1-4 retain historical baseline leads. Their suggested shorter/faster/easier outcomes and exit checks are investigation hypotheses, not mandatory refactor or benchmarking quotas; revalidate current code and choose the simplest complete resolution.

### Core (`src/core/`)

- **Scope:** 13 files, 13,934 lines, 174 commits. Owners: state, shell, validation, read model, diagnostics, palette and foundation CSS.
- **Review focus:** `state-tree-core.js` mutation and render ownership; `app-shell.js` dispatch and search lifecycle; `validation.js` draft boundary; `project-read-model.js` cache keys and disposal; `application-performance.js` recording bounds.
- **Shorter:** `validateSampleData` (1,365 lines) and `validateProjectBoard` (561) mix seed checks with evolving draft validation. Separate the seed-warning pass from the untrusted-draft pass so each is a readable unit.
- **Faster:** confirm list queries never scan whole collections per row; verify read-model invalidation cannot silently evict everything; check the shell does not rebuild unrelated surfaces on a module switch.
- **Easier:** split `foundation.css` (now 146 KB, 36 `!important`) into layout, responsive and utility ownership only if the cascade can be preserved; otherwise document the exception (CR-008). #698 removed dead selectors and replaceable overrides; the remaining exceptions are documented in code style.
- **Checks:** `tests/projects`, `tests/shared`, `tests/diagnostics`, `tests/search`; localization catalog; `node --check`.
- **Exit:** findings for validation separation and cascade ownership; measured read-model behavior; no unresolved Major in the module.
- **Sessions:** 2 (state/shell first, validation/diagnostics second).

### Shared (`src/shared/`)

- **Scope:** 30 files, 26,903 lines, 134 commits. Cross-view helpers, media, pickers, controls.
- **Review focus:** `shared-actions.js` as a grab bag; `media-previews.js` runtime and cache bounds; `resource-picker` controls and focus behavior (CR-001); `date-and-place-fields.js`; `relationships.js`.
- **Shorter:** inventory `shared-actions.js` by domain and propose an ownership split (media, navigation, activity, record actions) with load-order proof. Do not split before the inventory shows real clusters.
- **Faster:** verify preview caches stay bounded and disposal is real; check that picker searches use the shared read model instead of rescanning.
- **Easier:** finish the accessibility contract for shared controls; document the escaping policy for generated HTML (CR-010).
- **Checks:** `tests/shared`, `tests/search`, `tests/albums`, `tests/archive`; keyboard walk of shared pickers delegated to founder QA.
- **Exit:** accessibility findings closed or registered; escaping policy recorded; split proposal accepted or rejected with evidence.
- **Sessions:** 2 (helpers/actions first, media/pickers second).

### Localization (`src/localization/`)

- **Scope:** historical baseline 9 files, 8,687 lines, 138 commits.
- **Review focus:** #555 foundation and legacy coexistence; UI vs authored data, language state, catalog completeness, safe interpolation, pluralization and remaining legacy consumers.
- **Simpler:** replace the custom translation engine progressively instead of decomposing its dynamic rules merely for size. Keep legacy behavior only as needed during migration; no permanent second engine.
- **Faster:** use matched representative measurements when changing hot paths; reuse #471 evidence rather than repeating an app-wide campaign.
- **Checks:** existing catalog check, foundation/pilot validation, affected EN/RU and authored-content invariants.
- **Exit:** each owner accounted for under [localization migration](#localization-migration), with legacy retirement at integrated closeout.
- **Status (2026-12-08):** done. Owners migrated in #667–#678; the custom engine was retired in #680 (runtime −11,165 lines) instead of being decomposed.

## Wave 2 - High churn and high impact

### Places (`src/modules/places/`)

- **Scope:** 12 files, 16,319 lines, 9 tests, **146 commits** - the highest churn among feature modules.
- **Review focus:** `directory.js` (97 KB), `inspector.js`, `route-picker.js`, map adapter/runtime boundaries, review and duplicate flows, geocoder fallback.
- **Shorter:** `openPlacesRouteMenu` (857) and `renderPlacesInspector` (550) mix query, markup and event binding; extract render builders.
- **Faster:** list/map switching and marker recentering; confirm review counts are targeted lookups, not full scans; check geocoder cancellation and stale-result guards.
- **Easier:** the map adapter is the only hosted-only import path; document its failure modes in one place instead of spreading them across modules.
- **Checks:** `tests/places`; manual-only map behavior remains founder QA.
- **Exit:** findings for route menu and inspector decomposition; measured entry cost on the largest sample project.
- **Sessions:** 2 (directory/map first, inspector/review second).

### Family Tree (`src/modules/family-tree/`)

- **Scope:** 15 files, 10,418 lines, 22 tests, 106 commits.
- **Review focus:** `tree-elk-model.js` graph construction; `tree-elk-layout.js`; `tree-viewport.js` gesture handling; `scene-presentation` reuse; portrait leasing.
- **Shorter:** `solveElkTree` (1,269) and `refineElkTreeCentering` (595) are the layout core; extract occurrence resolution and centering passes behind named inputs.
- **Faster:** layout passes dominate cold entry; verify worker transport, cancellation on supersede, and that `queueMs` is measured rather than assumed.
- **Easier:** the ELK boundary is shared with Geneograph; make the adapter contract explicit so both callers cannot drift.
- **Checks:** `tests/family-tree` (22 checks); diagnostics recording for layout timing.
- **Exit:** decomposition finding for the layout model; measured cold/warm layout with the existing harness.
- **Sessions:** 2.

### Geneograph (`src/modules/geneograph/`)

- **Scope:** 31 files, 48,024 lines - the largest module - 20 tests, 113 commits. Split into three review units.
- **Unit A - scene and rendering:** `geneograph-scene.js`, `geneograph-pixi.js`, `geneograph-canvas-render.js`; dense/fallback boundaries, disposal, export bypass.
- **Unit B - editing and pickers:** `geneograph-editor-core.js` (208 KB), `geneograph-controls.js` (168 KB), `geneograph-pickers.js` (192 KB); `bindGeneographEditor` (1,189) and `bindGeneographPersonCardControls` (866) are the decomposition targets.
- **Unit C - layout, sync and export:** `geneograph-layout.js`, `geneograph-tree-review-model.js` (`geneoTreeImportPreview` 865), `geneograph-export.js`; Sync relative placement and bulk arrange planning.
- **Faster:** board open/render phases, picker candidate queries, z-order and hit-testing on large boards.
- **Easier:** three 200 KB files with shared mutable state are the main barrier; propose ownership cuts along scene/editor/layout lines, not file size alone.
- **Checks:** `tests/geneograph` (20 checks); diagnostics for board phases; founder QA for canvas interaction.
- **Exit:** one decomposition finding per unit; measured board open on the seeded board and the stress board.
- **Sessions:** 3.

### People (`src/modules/people/`)

- **Scope:** 14 files, 16,126 lines, 6 tests, 93 commits.
- **Review focus:** `relationship-editor.js` (156 KB), directory/profile rendering, review center, person search integration.
- **Shorter:** the relationship editor is one 156 KB file; separate link selection, parentage application and validation messaging.
- **Faster:** directory pagination already avoids full rendering; check preview changes do not rebuild the table.
- **Easier:** parentage rules are duplicated conceptually with `validation.js` and the project data contract; point to one owner.
- **Checks:** `tests/people` (6), `tests/family-tree` link scenarios, `tests/projects` drafts.
- **Exit:** relationship-editor decomposition finding; no divergence between editor rules and contract.
- **Sessions:** 2.

## Wave 3 - Content modules

### Archive (`src/modules/archive/`)

- **Scope:** 20 files, 23,822 lines, 4 tests, 59 commits.
- **Review focus:** `bindArchiveControls` (**1,509 lines**, the largest function found), library navigation, inspector, document preview and sanitization boundary.
- **Shorter:** decompose the controls binder into toolbar, selection, navigation and keyboard groups.
- **Faster:** thumbnail budgets, cache eviction, windowed filmstrip; confirm measurements match the documented bounds.
- **Easier:** DOCX/TXT/CSV preview paths duplicate the resource-picker viewer; point both at one renderer.
- **Checks:** `tests/archive` (4), build-time DOCX sanitization checks, localization.
- **Exit:** controls decomposition finding; one shared document-preview owner proposed.
- **Sessions:** 2.

### Albums (`src/modules/albums/`)

- **Scope:** 15 files, 17,400 lines, 3 tests, 44 commits.
- **Review focus:** `photo-actions.js` (88 KB), `dialogs.js` (`openAddToAlbumModal` 1,044, `openAddPhotosModal` 534), library grid/list, tagging.
- **Shorter:** the add-to-album modal mixes candidate search, tagging and commit; extract the commit path.
- **Faster:** grid resize and derivative preparation; verify previews are not regenerated on selection.
- **Easier:** sharing preview and picker code with Archive is the main duplication risk; review both together when either changes.
- **Checks:** `tests/albums` (3), shared media preview checks.
- **Exit:** dialog decomposition finding; duplication note shared with Archive.
- **Sessions:** 1-2.

### Notes (`src/modules/notes/`)

- **Scope:** 9 files, 13,539 lines, 4 tests, 39 commits.
- **Review focus:** `browser.js` (85 KB), `editor.js`, `notes-model.js`, `collections-links.js` (`openNoteCollectionsModal` 989), bulk selection and history.
- **Shorter:** the collections modal binder is the decomposition target; separate search, membership and commit.
- **Faster:** Quill mount reuse; verify bulk selection does not re-render the whole list.
- **Easier:** Quill delta handling is security-relevant; confirm HTML export is never invoked.
- **Checks:** `tests/notes` (4).
- **Exit:** modal decomposition finding; delta-only rendering confirmed.
- **Sessions:** 1-2.

## Wave 4 - Dormant and data

### Projects (`src/modules/projects/`)

- **Scope:** 2 files, 6,036 lines, 6 tests, 67 commits, but `gedcom-import.js` is 221 KB with a 1,067-line mapping function.
- **Review focus:** parse/map/commit separation, detached draft boundary, photo download, place matching.
- **Shorter:** `mapGedcomImportWithDiagnosticsBody` should become staged mappers with explicit intermediate shapes.
- **Faster:** 6,481-person import is the stress path; verify indexing and avoid repeated array scans per record.
- **Easier:** the file is the hardest to navigate in the repo; propose a parser/mapper/commit split in its own OpenSpec change.
- **Checks:** `tests/projects` (6); stress fixture import.
- **Exit:** mapping decomposition finding; import timing captured on the stress fixture.
- **Sessions:** 2.

### Product tour (`src/features/product-tour/`)

- **Scope:** 2 files, 3,393 lines, zero tests, 142 KB script.
- **Review focus:** step targeting, failure fallbacks, console warnings, interaction with disabled modules.
- **Shorter:** split step definitions from runtime targeting.
- **Exit:** low-priority findings only; no optimization work without a defect.
- **Sessions:** 1.

### Publish (`src/modules/publish/`) and Seed (`src/seed/`)

- **Scope:** Publish is an empty placeholder stub (23 lines, one script), disabled; Seed 2,016 code lines plus fixture data.
- **Review focus:** Publish must stay a clearly disabled placeholder; Seed must stay fictional, stable, and free of the temporary stress fixture at release.
- **Exit:** confirm boundaries only; no refactor while disabled.
- **Sessions:** 0.5.

## Cross-cutting themes

- Simplify oversized or mixed-responsibility code where a real seam and change benefit are demonstrated.
- Evaluate unnecessary abstractions and duplicate mechanisms against native APIs, existing packages, consolidation and focused dependencies; maintain one owner.
- Assess global/load-order risk (CR-009), unsafe authored/imported content reaching HTML sinks (CR-010), and actual CSS cascade ownership (CR-008), not raw counts.
- Migrate localization through #555 and audited owners; retain only necessary coexistence and protect authored content.
- Restore meaningful broken checks and prefer existing domain tests; do not introduce a runner or measurement tooling just to improve review statistics.

## Review session protocol

1. Confirm the head and clean tree; record the module and base ref.
2. Read the owning docs and the module's spec; trace one end-to-end flow before judging.
3. Capture relevant baseline evidence and triage signals for the scope; do not repeat already accepted measurements without need.
4. Review by risk: data invariants, state transitions, cancellation and failure paths, load order, escaping, accessibility, simplicity and localization migration coverage.
5. Run the module's tests and static checks. Do not run `npm run build` unless the review needs the artifact.
6. Write one dated report; add findings to the register with fix guidance and acceptance checks.
7. Update the progress table; distinguish review findings from implementation/verification and record localization coverage or deferral. Record comparable metrics only when measured.
8. Stop. Findings are not fixes.

Session output: report, register entries, metrics row, and a one-paragraph verdict. If a module needs more than one session, split by workflow, not by file.

## Definition of done per review

Review completion is distinct from remediation completion under #309. The following gates close a read-only review, not its implementation.

- Every Major finding is registered with fix guidance; none is silently accepted.
- The module's tests and static checks were run or explicitly deferred with a reason.
- Baseline metrics are recorded so a later review can show improvement.
- Cross-module duplication and ownership conflicts are noted with the other owner.
- Documentation and OpenSpec sync is checked, not assumed.
- Localization coverage and implementation follow-up are recorded; no source file was edited by the reviewer.

Remediation completion additionally requires independently verified authorized fixes, disposition of unresolved material findings and completed localization migration or founder-approved deferral.

## Progress tracker

| Module | Coverage wave | Review status | Report | Score |
| --- | --- | --- | --- | ---: |
| Repository baseline | 0 | done; refresh pending | [2026-12-03](reviews/2026-12-03-baseline.md), [correction](reviews/2026-12-06-correction.md) | 76 |
| Guard and measurement (0.1-0.4) | 0 | 0.1 done (`tests/shared/test-global-load-contract.cjs`, CR-009); 0.2–0.4 not started | - | - |
| Core: state/shell | 1 | Stage 2 reviewed and accepted; localized (#680) | [2026-12-07](reviews/2026-12-07-stage2-shared-mechanisms.md) | - |
| Core: validation/diagnostics | 1 | not reviewed; parentage rules moved to `shared/parentage-rules.js` (#697) | - | - |
| Shared: helpers/actions | 1 | Stage 2 reviewed and accepted; localized; escaping review in #693 | [2026-12-07](reviews/2026-12-07-stage2-shared-mechanisms.md) | - |
| Shared: media/pickers/controls | 1 | Stage 2 reviewed and accepted; localized (#668, #680) | [2026-12-07](reviews/2026-12-07-stage2-shared-mechanisms.md) | - |
| Localization runtime | 1 | done; legacy engine retired (#680) | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| Places: directory/map | 2 | Stage 3 reviewed; localized (#673); route picker and picker count scans in #694 | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| Places: inspector/review | 2 | Stage 3 reviewed; localized (#673) | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| Family Tree | 2 | Stage 3 reviewed; localized (#669) | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516158900) | - |
| Geneograph: scene/render | 2 | Stage 3 reviewed; localized (#675) | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| Geneograph: editor/pickers | 2 | Stage 3 reviewed; localized (#676); rollback and no-op saves in #692; split into 20 owner files (#696) | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| Geneograph: layout/sync/export | 2 | Stage 3 reviewed; localized (#677); file links and async export in #692 | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| People | 2 | Stage 3 reviewed; localized (#667); relationship editor split and shared parentage rules (#697) | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516158900) | - |
| Archive | 3 | Stage 3 reviewed; localized (#671); delete scope in #692; source link scans in #694 | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| Albums | 3 | Stage 3 reviewed; localized (#672) | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| Notes | 3 | Stage 3 reviewed; localized (#670); related-note updates in #694 | [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | - |
| Projects (GEDCOM import) | 4 | reviewed; localized (#674); split into nine files with a staged mapper (#695, CR-013, CR-015); settings invalidations in #694 | [2026-12-06](reviews/2026-12-06-gedcom-import.md), [#309 Stage 3](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7516159456) | 78 |
| Product tour | 4 | localized (#678); tour vs unsaved edits in #692 | - | - |
| Publish and Seed | 4 | Publish is an empty placeholder with two `common:publish.*` strings; Seed registers sample originals for provenance | - | - |

Historical scope estimates are planning aids, not commitments. Track implementation and localization progress in the existing findings/linked issues and add per-owner status here as work is completed; all migration statuses are pending assessment until evidence exists. Stage priority supersedes the former largest-file order.

## Risks and maintenance

- **Churn invalidates line references.** Places and Core changed 146 and 174 times in 45 days. Reviews state the head and findings cite behavior, not just line numbers.
- **Reviews must not block active work.** A stale report is superseded by a new one; findings stay live in the register.
- **Scope creep.** A module review that starts refactoring is no longer a review. Decomposition proposals need their own approved change.
- **Measurement fashion.** Do not invent performance budgets. Numbers need a method, a workload and cold/warm separation.
- **Disabled code.** Publish is reviewed for boundary correctness only while disabled.
- **Temporary fixture.** The #446 stress project remains internal QA; its removal stays a release gate, not a refactor task.
- **Maintenance trigger.** Consider a targeted re-review when churn, fixed Major findings or material spec changes invalidate earlier evidence; avoid automatic repeat campaigns.

## Next actions

1. Stages 0–2 accepted (founder, 7 December 2026): PR #650–#654, #660 and #665 merged. Findings fixed in those stages were verified in #703.
2. Stage 3 localization done (8 December 2026): module slices #667–#678, legacy engine retired in #680, RU missing-translations audit #699 and close-out #691. Localization findings CR-039, CR-040 and CR-045–CR-054 were verified in #703.
3. #692 data-loss investigation done (9 December 2026): CR-055 person dialog no-op saves, CR-056 export revisions and CR-057 tour leave guards fixed; Archive delete scope, person form rollback, match cache and board file relinking not reproducible. #693 HTML escaping review done (9 December 2026): one confirmed path, imported board identifiers, fixed as CR-058. #694 full-collection scans removed with before/after measurements (9 December 2026, [record](reviews/2026-12-09-collection-scans.md)). #695 GEDCOM import split done (9 December 2026): nine files, a staged mapper and a split dialog binder with byte-identical import output (CR-013, CR-015). #696 Geneograph editor split done (9 December 2026): `geneograph-editor-core.js`, `geneograph-pickers.js` and `geneograph-controls.js` became 20 owner files in the same load order, with byte-identical code. `bindGeneographEditor` and `bindGeneographPersonCardControls` were moved whole, as the Stage 3 review advised. #697 done (9 December 2026): `shared/parentage-rules.js` owns the parentage rules for both the editor and `validation.js`, and the relationship editor is split into eight files (53,744 random-graph parity results identical). #698 `foundation.css` cleanup done (9 December 2026): `!important` reduced from 41 to 36 (32 accepted drawer rules, 4 documented guards), 21 unused selector groups removed, Notes form rules moved to their owner. Computed styles were unchanged in 36 scenes per theme at three widths. Founder visual QA passed in both themes (CR-008 verified in #703).
4. Final EN/RU QA pass (#689) accepted by the founder on 9 December 2026, and #309 closed. The `localization-foundations` change is archived following founder acceptance of #555/#679; the additional live round-trip and test PR checks were waived, not performed. #703 verified all 49 fixed findings on 9 December 2026 ([report](reviews/2026-12-09-fix-verification.md)) and recorded CR-059 to CR-061. The founder accepted CR-044 as a known risk (`wontfix`).
5. Further Stage 4 work (GEDCOM mapper internals beyond the split, Tree layout algorithms, renderer scheduling, async lifecycles) gets its own sub-issue only with concrete evidence. New tooling, dependencies and CI changes need separate authorization.
6. The post-#309 structure review (9 December 2026, [record](reviews/2026-12-09-post-309-structure-review.md)) was filed as #701 with sub-issues #702–#713. #712 (module-boundary design) and the size-only part of #709 were closed by founder decision, and the `shared-actions.js` owner split moved to #708. The workflow review added four sub-issues: deploy on catalog changes (#714), read-only PR validation (#715), stronger load-order and catalog guards (#716) and Git policy alignment (#717). The stress fixture stays until the founder decides to remove it. #701 is closed; all authorized implementation slices are pushed. The founder reported final QA, 90 maintained checks, catalog validation and strict OpenSpec validation passing. The Pages workflow for `ab55722` completed successfully; an actual catalog-only deployment and first PR validation run still need their own evidence. Branch protection remains a founder-owned decision (#717). CR-059 to CR-061 remain fixed-pending-verification; use the register for their exact evidence and residual checks. Further refactoring requires concrete evidence, not file or function size alone.
