# Tests

Reusable regression checks are tracked in this directory, grouped by the domain they exercise. They use Node.js built-ins and the existing local application source and vendor bundles. No package installation, new test framework or build step is required.

| Directory | Purpose |
| --- | --- |
| `shared/` | Cross-module scene visibility, camera, scheduling and layer handoff |
| `family-tree/` | Layout, occurrences, routing, viewport, display settings, cache, recorder and internal stress-project checks |
| `projects/` | GEDCOM import and canonical project-data contract |
| `people/` | Person identity matching |
| `places/` | Unlinked Places and safe canonical reference handling |
| `notes/` | Search projection freshness and compatible rich-text editor retention |
| `search/` | Shared search scheduling, composition, cancellation and connected-input retention |
| `albums/` | Photo search freshness, tagging ranking, face regions, primary-photo cleanup and resize order |
| `temp/` | Ignored disposable test scripts, experiments and logs |

Run an individual reusable check from the repository root with a current Node.js version (Node 22 was used for the integrated Tree verification):

```sh
node tests/shared/test-shared-scene-presentation.cjs
node tests/geneograph/test-scene-stabilization.cjs
node tests/family-tree/test-family-tree-elk.cjs
node tests/projects/check-gedcom-import.cjs
node tests/projects/check-project-data-contract.cjs
node tests/people/test-person-match-engine.cjs
node tests/places/test-unlinked-places.cjs
node tests/search/test-shared-search-input.cjs
```

Select the checks relevant to the change. A nonzero exit means failure. `tree-cases.cjs` is a shared topology builder, not an executable test. The internal stress-project check must be removed with its temporary application fixture before open user testing; see the [removal guide](../doc/family-tree-stress-test.md).

## Global settings verification

Run `node tests/diagnostics/test-global-settings.cjs` for focused markup,
section navigation and scroll-state checks. Browser QA additionally covers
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
geocoder config, direct-file fallback and EN/RU About copy/focus behavior.

## Performance verification

Assert structural counts in Node fixtures: builds per compatible revision, collection or membership passes, query versus detail work, and release on switch, rollback or invalidation. Compare cold and warm browser paths on the same revision pairing, browser, viewport, theme, locale, data and operations. Include the sample, the internal stress fixture when available, and synthetic linked evidence. Record counts beside timings, specify the timing boundary, and agree budgets from measured results. Do not use hardware-dependent time assertions.

Use the existing Diagnostics recorder where available and disposable instrumentation for focused investigations. Record allowlisted aggregate metrics only. Keep private genealogy, record identifiers and unredacted traces out of the repository and shared diagnostics.

### Shared Albums and Archive preview regressions

Run `node tests/archive/test-archive-thumbnails.cjs` and `node tests/archive/test-archive-presentation.cjs`. The production-path test doubles cover warm offscreen retention and LRU pressure, immediate cache reuse during encode, visible-first scheduling, folder/layout lifecycle, derivative ownership and cache/element/byte caps, authored thumbnail budgets, async cancellation and project/source invalidation, compatible first/repeated desktop selection, select-all state, bulk fallback and active-only responsive markup with edit-safe breakpoint handling. The same preview suite exercises the Albums adapter through 267 targets, including lease protection, stale source replacement and the shared generation slot across a module switch. These tests do not establish real browser image decode, scrolling, focus, drag/drop or paint behavior. Repeat matched image-heavy scenarios and mixed documents/linked evidence in the browser; verify EN/RU, light/dark and native direct-file separately.

### Archive keyboard and upload staging regressions

Run `node tests/archive/test-archive-keyboard.cjs` and `node tests/albums/test-upload-staging.cjs`. They exercise production keyboard routing/geometry, initial workspace ownership, edit guards, Enter preview and navigation boundaries; staged progress state, bounded preview hydration, URL ownership and stale encode cleanup; and Archive mixed import outcomes with test doubles. The existing Archive presentation test covers retained selection. Run real browser checks of immediate navigation in each layout after entry, layout switch, folder open, refresh and preview dismissal; confirm input/menu/modal independence and narrow presentation. Test Albums/Archive and shared picker uploads with mixed-validity batches and 158 representative high-resolution images, including actual preparation/commit feedback before work, paint responsiveness, finalization, add/remove/cancel, partial failure, destination ownership and linked evidence. Verify EN/RU, both themes, hosted/direct-file; no mock establishes native paint or memory behavior.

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

### Mode E production acceptance (#529)

Use the same board snapshots, browser/device, viewport, locale, theme and action sequence on the pre-migration baseline and candidate. Record both revisions (local builds may omit revision metadata). Use fictional, private test data; do not commit recordings or genealogy data. Prepare production-format boards with 100, 200, 500, 1,000 and 2,000 person cards, each with sparse and dense mixed-style links; use 5,000 only for stress characterization. Record the actual object, link and project counts. Keep the geometry and workloads identical between builds; three runs per representative workload when practical.

1. Clear/Start Detailed Geneograph Diagnostics, open the board, repeat a warm return, select objects and links, search Layers, toggle tools/inspector, pan across long links, zoom through the 19–25% and 54–64% hysteresis bands in both directions and reverse rapidly. Check current geometry, no blank/double paint, correct overlap ordering, native controls and keyboard focus. Drag/resize a card and move a segment, waypoint and family rail. Click without moving, cancel a gesture, undo/redo; switch boards/projects and export full-board PNG. Include image, shape, drawing, panel, note and place objects. Compare direct-file and hosted, light/dark and EN/RU where applicable.
2. Let gestures settle before Stop/export. Compare synchronous render/interaction times, gesture update/commit times and frame callback gaps (not paint or input latency), admitted cards/groups, visible connector groups, Canvas card/stroke coverage and stroke writes. Counters sampled within active operation scopes are not continuous frame telemetry. Inspect browser Performance traces for layout, paint and long tasks; capture retained DOM and memory or a labeled proxy. Repeat key workloads with recorder inactive and Basic to identify overhead. Document missing evidence instead of inferring it.
3. Pass functional checks before accepting any speed improvement. Treat threshold values and budgets as tuning parameters, not universal performance guarantees. Keep Stage 3 open until founder verification, then separately address Sync and integrated #460 acceptance.
