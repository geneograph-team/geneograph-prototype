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
- [ ] #529 Stage 3 binds frame-budgeted admission and handoff to retained board DOM/SVG and current-geometry Canvas paint. Verify fallback readiness, geometry revisions, stacking, pinned editing overlays and atomic handoff during rapid zoom reversal.
- [ ] #530 measures Tree index construction time, retained memory and rendering benefits against a matched scan baseline, alongside separate layout-cache behavior. Keep accepted camera, zoom stages, routing and portraits.
- [ ] Founder checks both consumers in a real browser and captures matched production evidence. This stage has no browser performance or visual parity claim.
