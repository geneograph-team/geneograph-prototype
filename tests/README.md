# Tests

Reusable regression checks are tracked in this directory, grouped by the domain they exercise. They use Node.js built-ins, the existing local application source and the third-party packages installed in `node_modules/` (run `npm ci` first). No new test framework or build step is required.

| Directory | Purpose |
| --- | --- |
| `shared/` | Cross-module scene visibility, camera, scheduling, layer handoff and ELK transport/parity |
| `family-tree/` | Layout, occurrences, routing, viewport, display settings, cache, recorder and internal stress-project checks |
| `geneograph/` | Board editing, history, geometry, presentation, Pixi lifecycle, export and Sync |
| `projects/` | GEDCOM import and canonical project-data contract |
| `people/` | Person identity matching, search, directory preparation, read-model ownership and typed invalidation |
| `places/` | Unlinked Places and safe canonical reference handling |
| `notes/` | Search projection freshness and compatible rich-text editor retention |
| `search/` | Shared search scheduling, composition, cancellation and connected-input retention |
| `albums/` | Photo search freshness, tagging ranking, face regions, primary-photo cleanup and resize order |
| `archive/` | Preview leases, cache budgets, presentation and keyboard browsing |
| `diagnostics/` | Recorder lifecycle, instrumentation, build identity, Global Settings and the visit-counting loader |
| `temp/` | Ignored disposable test scripts, experiments and logs |

Run the full maintained suite from the repository root with `npm test` (`scripts/run-tests.cjs`). It finds every `test-*.cjs` and `check-*.cjs` script outside `tests/temp/` and runs each in its own Node process. It prints each result and the tail of any failure, then a pass/fail count, and exits nonzero on failure. Add filters to run only the scripts whose path contains one of them, for example `npm test -- geneograph check-gedcom`. The runner has no dependencies and adds no framework. It replaces the earlier "no custom runner" policy from #549 by founder decision in #702. The localization catalog check stays separate: `node scripts/check-localization-catalog.cjs`. Pull requests into `default` run the catalog check, `npm run build` and `npm test` in the read-only `Validate pull request` workflow (`.github/workflows/validate-pull-request.yml`), which has no secrets, write access or deployment. It runs on Linux, so a check that passes only on Windows still fails there.

Run an individual reusable check with a current Node.js version (the repository pins Node in `.nvmrc`):

```sh
node tests/shared/test-shared-scene-presentation.cjs
node tests/shared/test-global-load-contract.cjs
node tests/geneograph/test-scene-stabilization.cjs
node tests/family-tree/test-family-tree-elk.cjs
node tests/projects/check-gedcom-import.cjs
node tests/projects/check-project-data-contract.cjs
node tests/people/test-person-match-engine.cjs
node tests/places/test-unlinked-places.cjs
node tests/search/test-shared-search-input.cjs
```

Two guards cover the shared classic-script scope and the catalogs. `shared/test-global-load-contract.cjs` fails when a top-level name (function, class, `var`, `let` or `const`) is declared by two scripts in `src/index.html`, or twice in one. `shared/test-i18n-literal-keys.cjs` fails when a literal key in `src/` is missing from any catalog language, whether it is passed to `i18nT('namespace:key')` or to a module helper such as `peopleText('editor.key')`; the helpers are found from their `i18nT` prefix. Keys built at runtime are checked when exercised by missing-key diagnostics. The shared `i18n-test-context.cjs` makes unexpected reported missing translations fail its consuming suites; it does not detect UI text that bypasses localization entirely.

Select the checks relevant to the change. A nonzero exit means failure. Maintained executable scripts use `test-*.cjs` or `check-*.cjs` names within domain directories; exclude ignored `tests/temp/` and non-executable helpers. Run each executable in its own Node process. For example, `family-tree/tree-cases.cjs` builds fresh synthetic topologies and `geneograph/source-section.cjs` extracts named production-source sections, failing explicitly if a section boundary is missing. Neither is a standalone test.

## Test selection and maintenance

Follow the risk-based verification policy in [AGENTS.md](../AGENTS.md#6-verification-and-completion). This is an exploratory prototype, not a coverage-driven production test program.

| Regression risk | Preferred evidence |
| --- | --- |
| Canonical records, relationships, evidence, project isolation, transactions, import/export and Sync | Deterministic regression checks, including invalid, cancel, repeat and rollback cases where applicable |
| Geometry, algorithms, shared cache/resource ownership and asynchronous lifecycle | Deterministic invariants, work counts, cancellation and failure cases; real-browser evidence for native behavior |
| Ordinary UI interaction | Existing focused checks or a new regression case where significant risk warrants it; founder browser QA |
| Styling, copy and visual exploration | Review and targeted static checks plus founder visual QA where relevant; automate only meaningful stable contracts |
| Investigations and experimental benchmarks | Disposable scripts or recordings in ignored `tests/temp/` |

Extend an existing suitable suite before creating another executable. Preserve distinct scenarios and fresh process isolation; extract only genuinely shared setup into small domain-local helpers. Do not consolidate merely to reduce file count. Assert outcomes and stable invariants rather than incidental implementation details, exact private markup or palette-token names. Structural checks may protect meaningful responsive layout, focus, accessibility or ownership contracts; they do not prove actual browser layout, input or paint.

When rationalizing checks, explain what changed, why, and how the protected behavior is still covered. Review unique material coverage reductions with the founder before proceeding. Verify changed helpers' failure paths and do not weaken tests just to make a run pass. Keep the existing localization checks and the internal stress-project check in the maintained suite while their corresponding behavior and fixture exist. Remove the internal stress-project check with its temporary application fixture before open user testing; see the [removal guide](../doc/family-tree-stress-test.md).

Run targeted suites for focused changes and the full maintained suite for broad cross-module changes, test-suite maintenance and integrated closeout. Report the exact commands, tested revision and working changes, Node version/environment, pass/fail counts, timeouts and unperformed checks. When comparing suite duration, use the same process execution method and environment; do not infer performance gains from ordinary timing variation. No coverage target, permanent test per issue or additional framework is required.

## Agent verification protocol

The [agent instructions](../AGENTS.md#6-verification-and-completion) define permissions and acceptance gates. Follow the risk-based test selection above; keep exploratory work disposable, add/extend deterministic regression coverage for significant uncovered risk, and do not invent frameworks or duplicate checks. Run intermediate checks only when needed for baseline, reproduction, prerequisites, safety or explicit requirements; fix relevant failures and rerun affected checks without expanding scope into unrelated failures. Batching never waives acceptance criteria.

Relevant interactive checks include EN/RU, light/dark, desktop/mobile, keyboard/focus, selection/modal states, feedback and the browser console. Data changes must preserve identity, relationships, source links and project scope. Syntax checks or isolated mocks alone do not prove that the user workflow works.

**Founder-led browser QA is the default to conserve agent tokens.** After implementation and agent-side verification, provide a compact browser checklist for the founder: exact build/environment, setup or sample workload, essential steps, expected outcomes and requested Diagnostics or screenshots if needed. Delegate visual parity, layout/interaction, ordinary navigation, language/theme/responsive/keyboard and hosted/local-server checks where practical. Reuse founder recordings and accepted evidence for unchanged behavior; avoid repeated full browser matrices or indiscriminate screenshots.

Agents may run a minimal targeted browser test without separate approval when technical evidence cannot reasonably be obtained from deterministic tests or founder QA (for example, debugging a reproduced defect, actual worker execution, native input/paint profiling, outgoing analytics payloads, or a critical failure/rollback path). Explain the reason and limit the run to the necessary scenario; seek founder direction before broad browser campaigns or repeated profiling. An explicit founder request for browser QA takes precedence within the assigned scope. Do not launch a browser for documentation-only changes. Do not skip security, data-integrity, compatibility or performance evidence merely to save tokens.

For necessary local browser work, build first and reuse `http://127.0.0.1:8000/`; otherwise use a temporary local static server without dependencies or tracked files. Do not weaken browser security. Hosted maps/geocoding may require permitted referrer/network testing.

Keep implementation status, agent-executed checks, founder-reported results and pending/unperformed checks distinct. Pending founder QA is a verification or closeout dependency, not a reason to interrupt independent implementation. Never mark delegated QA as passed before receiving the result, and do not close/archive a change with unresolved material acceptance criteria unless the founder explicitly accepts the deferral under the applicable completion rules. No repeated browser run solely to produce more evidence of unchanged behavior.

Before handoff, review edited files for unrelated changes, temporary artifacts and whitespace; local agents use permitted Git inspection and preserve existing staged and unstaged user changes, while connected GitHub PR agents review their branch diff. Report the exact tests performed, their results, unresolved acceptance criteria, untested browser behavior and risks. If automated QA is unavailable, explain why and give specific manual steps; **never claim unperformed QA passed**. Do not conflate implementation checks with user experience verification.

## Global settings verification

Run `node tests/diagnostics/test-global-settings.cjs` for focused markup,
section navigation, scroll-state and structural surface/radius checks. Exact
palette-token choices remain a visual QA concern. Browser QA additionally covers
content-only scrolling, stable header/footer, keyboard focus, narrow and
very short viewport fallback, EN/RU, themes, tour and Diagnostics confirmations.

## Notes bulk selection and history

Run `node tests/notes/test-notes-bulk-history.cjs` alongside the existing Notes editor-retention, search and review regressions. Real browser QA covers Quill History, mixed collection decisions, responsive row actions and modal/focus lifecycle.

## Build identity verification

Run `node tests/diagnostics/test-build-info.cjs`. The test uses a disposable
Git repository outside the canonical checkout, checks tag selection,
generation, runtime normalization, About markup/copy text and Diagnostics
agreement. Git and Node are required for this developer test, not the
static runtime. Separately check the actual Pages artifact, existing
geocoder config, local HTTP(S) serving and EN/RU About copy/focus behavior.

## Performance verification

Assert structural counts in Node fixtures: builds per compatible revision, collection or membership passes, query versus detail work, and release on switch, rollback or invalidation. Compare cold and warm browser paths on the same revision pairing, browser, viewport, theme, locale, data and operations. Include the sample, the internal stress fixture when available, and synthetic linked evidence. Record counts beside timings, specify the timing boundary, and agree budgets from measured results. Do not use hardware-dependent time assertions.

Use the existing Diagnostics recorder where available and disposable instrumentation for focused investigations. Record allowlisted aggregate metrics only. Keep private genealogy, record identifiers and unredacted traces out of the repository and shared diagnostics.

### Shared Albums and Archive preview regressions

Run `node tests/archive/test-archive-thumbnails.cjs` and `node tests/archive/test-archive-presentation.cjs`. The production-path test doubles cover warm offscreen retention and LRU pressure, immediate cache reuse during encode, visible-first scheduling, folder/layout lifecycle, derivative ownership and cache/element/byte caps, authored thumbnail budgets, async cancellation and project/source invalidation, compatible first/repeated desktop selection, select-all state, bulk fallback and active-only responsive markup with edit-safe breakpoint handling. The same preview suite exercises the Albums adapter through 267 targets, including lease protection, stale source replacement and the shared generation slot across a module switch. These tests do not establish real browser image decode, scrolling, focus, drag/drop or paint behavior. Repeat matched image-heavy scenarios and mixed documents/linked evidence in the browser; verify EN/RU, light/dark and hosted/local-server behavior separately.

### Archive keyboard and upload staging regressions

Run `node tests/archive/test-archive-keyboard.cjs` and `node tests/albums/test-upload-staging.cjs`. They exercise production keyboard routing/geometry, initial workspace ownership, edit guards, Enter preview and navigation boundaries; staged progress state, bounded preview hydration, URL ownership and stale encode cleanup; and Archive mixed import outcomes with test doubles. The existing Archive presentation test covers retained selection. Run real browser checks of immediate navigation in each layout after entry, layout switch, folder open, refresh and preview dismissal; confirm input/menu/modal independence and narrow presentation. Test Albums/Archive and shared picker uploads with mixed-validity batches and 158 representative high-resolution images, including actual preparation/commit feedback before work, paint responsiveness, finalization, add/remove/cancel, partial failure, destination ownership and linked evidence. Verify EN/RU, both themes, hosted/local-server; no mock establishes native paint or memory behavior.

### Performance Diagnostics recording checklist

1. Use the same build, browser/version, device, viewport, locale, theme, protocol and dataset for compared runs. Record these separately using synthetic workload labels and counts.
2. Use Whiskerfield, the internal 6,481-person / 1,950-family workload when available, and synthetic evidence/place/media-heavy projects for relevant modules. Keep private projects local. Never commit project data or exported traces.
3. Clear before each recording. Use Basic for short operation sequences and Detailed for selected-module render attribution and page-wide browser aggregates in either scope. Run a clean entry followed by warm repeats. Repeat several times with the same sequence. Export after each run.
4. Check capacity and dropped count. Shorten the sequence or narrow scope if samples roll out of the 4,096-entry operation buffer (256 in older builds). Compare the same operation and workload counts before using timings from #452 or a newer baseline.
5. Read synchronous, asynchronous and Tree durations according to their boundaries. Compare cache builds/hits and matched/prepared/rendered counts. Parent and child timings, and inclusive stages, can overlap. Investigate unexplained time in DevTools. Avoid inferring exact paint, decode or wait time from a timing difference.

For a clean #459 or later baseline, Clear, select scope and mode, Start once, run the sequence, wait for browser observation to settle, then Stop and export. If the export spans multiple starts, compare the top-level summaries only with samples whose `recording` matches `summaryCoverage.recording`. Older operation rows remain usable. Where present, epochSummaries retains the most recent eight epochs of volume, frame, media and long-task summaries. Historical read-model and Archive detail remain unavailable. Export before restarting when each run needs its own aggregate. Allow a separate event-loop turn before Stop so already finished tasks can be delivered. A long task still running during Stop cannot reliably appear in that recording. Treat canceled or stopped gesture durations as partial elapsed time.

### Schema 3 workload and attribution fields

- Epoch environment is sampled at Start. Build comes from existing artifact metadata. If missing, record the benchmark build identifier or a SHA-256 from the exact tested artifact and label it separately from a source revision. Time fields and histogram bounds are milliseconds. Viewport is in CSS pixels. CPU and memory are browser hints. Null means unavailable.
- Epoch operation summaries group module, kind, timing and outcome. Histograms use the listed inclusive upper bounds plus an overflow bucket. Includes observed finishes even if the operation row was evicted. Incomplete is started minus finished, including evicted pending operations with no observed finish before Stop. Use parentSeq to avoid treating nested operations as independent interactions.
- Detailed Albums rows include render path and matched/displayed counts when applicable. Displayed grid count includes card shells. Project counts are scoped to the current read-model generation and refreshed when relevant revisions change. Media bytes use known canonical size metadata, with coverage counts.
- Synchronous coverage is the union of explicitly measured nested intervals in one trace. Inclusive named stages can overlap. The remainder is uncovered elapsed time. Browser layout and paint require separate browser evidence.
- A frame opportunity is a coalesced animation-frame callback. Long tasks are page-wide, including outside selected modules. Stop drains delivered records and cannot capture a task still running. Image measurements cover observed Grid, List and inspector preview elements, including repeat mounts, with a limit of 256 pending listeners. Canceled means observation ended, including at Stop. Natural dimensions are observed, and bytes are metadata. Decode, preview queue and cache fields are null until instrumented through epoch-scoped hooks.

## Test data and temporary work

Build small deterministic synthetic cases within the relevant test or a domain-local helper. Do not commit exported genealogy projects, private photos, ad hoc logs, generated screenshots or large standalone fixture datasets. Put all disposable investigations and their outputs under `tests/temp/`; only that directory's ignore file is tracked. Use disposable browser sessions for interactive QA, then report the actual checks and limitations.

## Pipeline tooling

Keep pipeline-critical utilities separate in `scripts/`. The existing deployment localization gate remains at `scripts/check-localization-catalog.cjs`; run `node scripts/check-localization-catalog.cjs` after localization edits. Do not change the pipeline without explicit approval.

### Geneograph responsiveness recording (#529)

Use Detailed scope for Geneograph, Clear and Start, open/reopen a populated board, click canvas/object/layer/connection selections, type layer search, toggle inspector, edit and undo/redo, drag/resize/pan/zoom, move connector segments, and exercise Sync open/search/stage/Apply/Cancel. End gestures and allow wheel bursts to settle before Stop/export. Compare with Basic and inactive browser profiling on the same workload. `interaction` actions are allowlisted; `editorRefresh` means an unclassified refresh, not a specific user action. Explicit refresh tags time the refresh, not necessarily preceding event preparation. `gesture` is asynchronous elapsed time from first observed update or commit, with summed/max measured handler time, commit time and consecutive visible requestAnimationFrame callback gaps (over 33/50 ms counts, not dropped-frame or paint estimates). One active canvas/layer gesture or 160 ms idle-separated wheel/connection-preview burst is observed; interruption, Stop, module exit and stale callbacks end observation without altering actual gestures. Basic does not sample continuous gesture updates. Card fit pass counts refer to additional corrective class passes, not browser layout passes. Pointer traces begin on the first observed movement/commit, not pointerdown; separately timed history preparation may precede them. Render and gesture phases may overlap; object counts describe emitted markup or geometry writes, not visible pixels. Within an active trace, `cards` and `connectors` include scene admission; nested `binding`, `localization`, `autoSize` and `scene` timings identify measured preparation and Canvas calls, not browser paint. Later scheduled scene frames are not attributed to that trace. Sync snapshot counts include every cloned record and plan hits/misses are actual reuse decisions. Browser Performance profiling remains necessary for paint, input latency and unattributed work.

### Geneograph production presentation verification (#529, #542, #543, #460)

The accepted viewport uses DOM/SVG and locally pinned PixiJS WebGL. Canvas2D remains valid for hit testing, media and export, not as a third viewport renderer. Use the [shared scene specification](../openspec/specs/shared-scene-presentation/spec.md) and #460 integrated checklist; archived lab Mode E evidence is not a new production acceptance mandate.

Use the same board snapshot, build identity, browser/device, viewport, locale, theme and action sequence for comparisons. Record actual project, board object and connection counts. Exercise ordinary and dense representative boards, warm return, pan across long links, cursor-anchored zoom through detail/representation changes, rapid reversal, selection, native rich content, keyboard and drag/resize/marquee, segment/rail edits, undo/redo, board/project switches and PNG export. Test fallback while Pixi initializes, is unavailable or loses context, and recovery where technically feasible. Preserve correct native editing and current geometry without blank or duplicate base representations.

Report actual available synchronous stages, gesture handler/commit timings, callback gaps (not paint/FPS), resource counts and memory measurements or labeled proxies. Separate historical lab and current production evidence, cold and warm work, and canceled outcomes; reuse accepted child evidence. Check retained resource ownership across transitions. Report unperformed coverage, including protocol, locale/theme, narrow, low-end and browser variations, rather than inventing results. Reuse the accepted #460 evidence for unchanged behavior; no broad retuning without a reproduced regression.
