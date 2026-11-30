# Verification

- [x] Inspect the approved V3 and existing Tree and Geneograph presentation paths.
- [x] Adopt shared visibility, semantic tier selection, frame lifecycle and keyed joins in Tree.
- [x] Adopt shared camera and coalesced wheel scheduling in Geneograph, including cancellation on exit and runtime replacement.
- [x] Verify grid and scan equivalence, negative and huge bounds, crossing segments, key order, incremental updates, pinning, camera anchoring, obsolete frames, visible-first budgets and layer handoff with deterministic tests.
- [x] Run Tree, Geneograph, project-contract and Diagnostics suites.
- [x] Verify wheel and zoom-settle cancellation, same-runtime supersession and protection of successor boards. Run the shared check from `tests/shared/`.
- [x] #529 Stage 2 binds the shared index to retained Geneograph DOM/SVG using screen-space overscan and incremental geometry updates. Deterministic coverage includes crossing segments, interaction pins and frame cancellation.
- [x] #529 retains connector SVG and unchanged groups during live geometry edits. Geometry changes feed the existing visibility index without replacing the SVG.
- [x] #529 can transfer the eligible bottom run of connector strokes to viewport Canvas at lower zoom or high density. Canvas readiness and SVG stroke masking are published in the same frame. SVG hit targets and export stay available.
- [x] #529 reuses compatible segment bounds and Path2D resources across route publications. The PNG snapshot renders complete board detail without publishing live connector entries.
- [x] #529 uses shared frame admission for visible cards and overscan. A current-geometry object Canvas covers transient incomplete visible work when available. Mounted pins remain outside the handoff.
- [x] #529 persistent overview paints cards in model order and mounts interactive pins on demand. Canvas pointer targets use the shared index and the existing card actions.
- [x] #529 admits SVG connector groups from the shared segment index, retains long crossing routes and budgets overscan. Visible SVG controls stay mounted until dense Canvas route picking is ready.
- [x] #529 Canvas route picking uses rendered Path2D geometry and rehydrates a native route pin on interaction. Compatible Canvas strokes can now omit their SVG groups.
- [x] #529 returns compatible visible SVG groups under the shared hydration quota. Canvas covers pending work and the frame publishes SVG only when the run is ready.
- [x] #529 admits compatible connector runs around native SVG groups with at most four viewport backing stores. Deterministic coverage verifies interleaved mounting and paint-order picking.
- [x] #529 preserves connector backing pixels across hydration frames when the viewport and ordered strokes match. Tests check reuse and invalidation after style and camera updates.
- [x] #529 adds object Canvas context-loss recovery and focused regression coverage for route gesture history.
- [x] #529 Stage 3 founder verification of frame-budgeted admission and handoff: fallback readiness, geometry revisions, stacking, pinned editing overlays, keyboard navigation and rapid zoom reversal. *(Closed & archived 2026-11-30 alongside `#542`/`#543`; Geneograph responsiveness archived to `openspec/changes/archive/2026-11-30-geneograph-responsiveness`.)*
- [ ] #530 measures Tree index construction time, retained memory and rendering benefits against a matched scan baseline, alongside separate layout-cache behavior. Keep accepted camera, zoom stages, routing and portraits.
- [ ] Founder checks both consumers in a real browser and captures matched production evidence. This stage has no browser performance or visual parity claim.

#543 & #530 status (2026-11-30):
- Geneograph moved to the two-pipeline presentation architecture (DOM/SVG + PixiJS WebGL2; `#529`/`#542`/`#543` closed & archived).
- `#530` implemented cross-module Tree layout cache retention (`retainRecent: true` tied to `project-read-model.js` generation/disposal and a 12,000-node cumulative LRU budget), indexed `treeSceneConnectors` (`3,558.9 ms` → `96.1 ms`, `37.03x` speedup on 2,000 obstacles / 3,997 routes with bit-for-bit parity), zoom-guarded `renderTreeViewport` pan writes, indexed `flatten()` validation (`O(P+F+E)`), and deterministic `createSceneVisibility` index vs scan equivalence (`12.68 ms` build over 5,997 items; `1.91 ms` indexed vs `12.20 ms` scan across 50 viewport pans). Pending Founder Browser QA for `#530`/`#533` closeout.
