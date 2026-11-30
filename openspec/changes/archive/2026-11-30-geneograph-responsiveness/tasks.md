# Tasks

- [x] Add allowlisted action, phase, workload and aggregated pointer/wheel instrumentation to existing recorder.
- [x] Add focused deterministic recorder regression coverage and update measurement protocol.
- [x] Check source syntax and isolated recorder behavior (including 500 updates in one trace, scope/epoch, callback gaps, cancellation, privacy and reentrancy).
- [x] Retain the editor shell during ordinary object selection and deselection. Cover card and connector identity, resize handles, inspector binding, focus and scroll in deterministic tests.
- [x] Apply shared spatial visibility to retained Geneograph cards and connector groups. Cover overscan, crossing segments, offscreen model queries, live geometry and SVG replacement, edit/focus/drag pins and obsolete frame cancellation in deterministic tests.
- [x] Run Stage 2 deterministic regressions and record founder acceptance of the Stage 2 tests.
- [ ] Capture Stage 2 browser measurements on matched boards. Compare admission counts with mounted counts and check keyboard focus, editing, undo/redo, project switches and full-board export.
- [x] Retain the connector SVG during live geometry edits, update coordinate-only changes in place and limit replacement to structurally changed connector groups.
- [x] Add hysteretic Canvas stroke presentation for eligible connectors using the existing viewport frame and current routes. Preserve SVG hit targets, ordering, active controls and the full SVG export path.
- [x] Verify connection inspector context menus after targeted refresh. Reuse compatible connector stroke resources and report painted strokes alongside visible connector groups.
- [x] Build PNG snapshots from complete board model content at full detail, independently of the live viewport.
- [x] Make canvas object bindings attachable to one newly mounted article, and allow auto-sizing to take an explicit batch of board objects.
- [x] Mount cards from viewport and pin demand, preserve retained order, and hydrate bounded overscan in the shared frame. Fit and bind newly admitted cards.
- [x] Hydrate visible cards before overscan under a shared frame quota. Paint incomplete visible demand from live geometry, preserving mounted pins and restoring DOM in the same frame when visible demand is ready.
- [x] Use spatial model picking for Canvas-represented cards and keep persistent overview to interactive pins while Canvas is available. Share production card actions and respect overlapping paint order.
- [ ] Verify Canvas card pointer routing, editing, keyboard navigation and ordering in real browser transitions.
- [x] Mount SVG connector groups from viewport and pin demand. Budget overscan admission and retain the full model export.
- [x] Move the compatible connector paint prefix to Canvas without mounting its SVG groups. Hit-test current paths and pin the SVG group before invoking existing route actions.
- [x] Budget visible SVG hydration for Canvas-compatible routes before overscan. Keep current Canvas paint until the visible SVG run is ready, including on rapid zoom reversal.
- [x] Paint compatible runs on both sides of SVG-only connectors in stack order. Bound Canvas backing stores and respect the same order when picking.
- [x] Reuse connector Canvas pixels for an unchanged viewport and stroke run. Invalidate on paint, geometry, viewport or Canvas context changes, and distinguish Canvas coverage from stroke writes in Diagnostics.
- [x] Add regression coverage for object Canvas context loss/restoration and deferred waypoint/segment history, including no-op, cancel and unrelated pointer release.
- [ ] Verify Canvas route controls and inline Canvas stacking in the browser. Measure residual SVG groups on dense mixed-style boards.
- [ ] Implement Stage 3 semantic zoom, frame-budgeted hydration and atomic current-geometry Canvas fallback with dense-edge handling.
- [ ] Run native regression suite and hosted/direct-file browser tests, including interaction and overhead profiling; collect founder baseline with improved instrumentation.
- [ ] Profile remaining unclassified actions and optimize measured causes per #529, with structural and browser regression evidence.
- [ ] Founder acceptance, reconcile canonical specifications and archive.

Stage 3 correction is in progress. Marquee cleanup and cancellation restore the prior selection; membership and connector candidates use current-board indexes before exact intersection tests. Canvas highlights and object dimming, object-specific fallback, native media retention, scene publication and targeted geometry updates have focused Node coverage. Group drag pins its active owner rather than every offscreen moved item. Object moves, resize and family-rail gestures defer history until commit. Auto-sized cards update the index individually and publish connector geometry once per admission pass. Sidebar ownership and Canvas person appearance use scoped indexes; unchanged Canvas pixels are reused. Detailed traces attribute measured card, connector, fit, binding and Canvas work inside active actions; separately scheduled frames remain unattributed.

Local in-app browser evidence: a 10% Whiskerfield marquee selected 13 objects and 16 connections and disappeared on release; a later 40% single-card move, undo and redo restored the observed positions without console errors. These are narrow checks, not matched performance or founder acceptance. Complete presentation parity, cooperative paint budgeting, current-build mixed/route/resize checks, matched profiling and founder verification remain open. Sync is excluded.

Follow-up in progress against `732107f`: forced selection reconciliation after marquee cancellation and a targeted routing-inspector update have been implemented. Compatible interactive pins can use the existing Canvas base with native controls, and native-only overscan is prepared through the existing admission quota; the Canvas planner favors uncovered runs. These edits have not been tested. Newly visible native-only content and excess incompatible runs can still require unbounded synchronous mounting, so the requested admission correction is not complete.

Further follow-up: forced reconciliation also recreates resize and connector controls even when their selection classes already match, and Canvas planning uses the actual visible entries rather than offscreen interaction pins. Native-only overscan is prioritized in dense overview.

Performance recovery against `9f7fec9` (`dev.34` founder QA failure: zoom up to 458.8 ms, pan gaps up to 604.2 ms, selection median 168.2–277 ms, localization 1,449.2 ms in EN, move-group 58–65 ms/update):
- Separated global `applyLanguage()` in `src/localization/runtime.js` (body-only) from scoped DOM translation and skipped `localizeUI` on English card admission.
- Decoupled wheel zoom (`fromWheel: true`) from synchronous `frame.flush()` so wheel bursts coalesce via `frame.request()`.
- Preserved continuous Canvas runs across compatible interactive pins (`geneoObjectCanvasRuns` breaks only on `nativeOnly`), kept static object Canvas pixels reusable across selection changes via a lightweight selection overlay, and fixed `context.font` / `paintState.lastFont` desync by replacing `context.save()/restore()` around dimmed cards with `globalAlpha`.
- Narrowed geometry updates (`geneoUpdateSceneGeometry` invalidates only moved `cardPaintCache` keys; `updateGeneographLiveGeometry` passes `affectedNodeIds` to `renderGeneographConnectors` to reuse unchanged connection entries) and made `expandGeneographCanvasNearEdge` update bounds/scroll/SVG viewBox in place.
- Verification (Node `v26.13.0`): syntax checks (`node --check`), `node scripts/check-localization-catalog.cjs`, `openspec validate --strict --changes` (2/2), and all 14 Geneograph/shared Node regressions passed. Stage 3 and #533 remain open pending matched browser retest; #540 and #542 excluded.

#543 Phase 2 cutover & PNG export completion (2026-11-30):
- Graduated pinned PixiJS `v8.14.2` (`src/vendor/pixi-8.14.2/`, `src/modules/geneograph/geneograph-pixi.js`) into the live scene presentation path (`src/modules/geneograph/geneograph-scene.js`), verified in browser (`(9).json`), and retired temporary Canvas2D viewport slots so unavailable/initializing WebGL degrades cleanly to DOM/SVG (two-pipeline architecture).
- Fixed `QA 1000 — Dense` PNG export `RangeError` via direct-canvas export (`src/modules/geneograph/geneograph-export.js`, verified on local server), and migrated `connectionSelection` sidebar disclosure updates to `{ listOnly: true }`.
- Applied final PixiJS `nameFont` px parsing fix (`src/modules/geneograph/geneograph-pixi.js`) and removed legacy 4-run cap in `geneoObjectCanvasRuns` (`src/modules/geneograph/geneograph-scene.js`); `17/17` Geneograph/shared regressions pass.
- Archived `2026-11-30` at founder direction alongside closure of `#529`, `#542`, and `#543`.
