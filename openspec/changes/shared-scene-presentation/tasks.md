# Verification

- [x] Inspect the approved V3 and existing Tree and Geneograph presentation paths.
- [x] Adopt shared visibility, semantic tier selection, frame lifecycle and keyed joins in Tree.
- [x] Adopt shared camera and coalesced wheel scheduling in Geneograph, including cancellation on exit and runtime replacement.
- [x] Verify grid and scan equivalence, negative and huge bounds, crossing segments, key order, incremental updates, pinning, camera anchoring, obsolete frames, visible-first budgets and layer handoff with deterministic tests.
- [x] Run Tree, Geneograph, project-contract and Diagnostics suites.
- [x] Verify wheel and zoom-settle cancellation, same-runtime supersession and protection of successor boards. Run the shared check from `tests/shared/`.
- [ ] #529 binds the shared index, admission and handoff to retained board DOM/SVG and current-geometry Canvas paint. Verify fallback readiness, geometry revisions, stacking, pinned editing overlays and atomic handoff during rapid zoom reversal before removing the existing rebuild path.
- [ ] #530 measures Tree index construction time, retained memory and rendering benefits against a matched scan baseline, alongside separate layout-cache behavior. Keep accepted camera, zoom stages, routing and portraits.
- [ ] Founder checks both consumers in a real browser and captures matched production evidence. This stage has no browser performance or visual parity claim.
