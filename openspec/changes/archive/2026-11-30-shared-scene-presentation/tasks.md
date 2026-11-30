# Verification and closeout

## Shared architecture

- [x] Inspect accepted Mode E and both consumers; adopt common visibility, camera, keyed joins, tier and frame primitives where applicable.
- [x] Verify scan/grid equivalence, negative and large bounds, crossing segments, stable keys/order, incremental updates, pins, cancellation and visible-first hydration through the reported shared and feature regression suites.
- [x] #529/#542/#543 accepted board migration, retained interaction improvements and PixiJS production cutover. Retired temporary Canvas2D viewport painter; native editing/fallback and direct-canvas PNG export retained. See [accepted board cutover](https://github.com/geneograph-team/geneograph-prototype/issues/543#issuecomment-7279702779).
- [x] #530 accepted Tree geometry cache retention, indexed connector preparation/flatten validation and zoom-only pan write guards. See [accepted Tree evidence](https://github.com/geneograph-team/geneograph-prototype/issues/530).
- [x] Focused source audit at `8c7c5a1`: `scene-presentation.js` remains a small presentation-only contract; Tree uses shared index/keyed joins and its own D3 camera/frame, Geneograph uses shared index/camera/visible-first admission and its own scene/zoom/settle frames. PixiJS draws inside the board scene pass with `autoStart: false`, not a continuous ticker; its persistent application hides the canvas and releases active card views on scene disposal. Last-board edge chunks, cached card contexts (up to 256) and font resources can persist for compatible reuse. Tree disposal releases DOM/portrait leases; its completed-geometry LRU has separate project-generation lifecycle. No renderer migration, duplicate canonical graph or solver work required.
- [x] Reconcile the current shared scene contract, source map and design document; supersede temporary viewport Canvas2D handoff requirements. Preserve unrelated Canvas export/hit-test/media use.

## Evidence and limits

- Board production cutover: #543 founder acceptance and 17/17 reported regression passes; local HTTP PNG verification. Do not equate research-lab callback-gap measurements with production FPS.
- Tree implementation: #530 reports 37/37 Tree/shared/Geneograph regression passes plus syntax/localization/strict OpenSpec checks before this documentation change. Synthetic indexed connector comparison 3,558.93 ms → 96.1 ms with path parity; visibility index build 12.68 ms, 50 queries 1.91 ms indexed vs 12.20 ms scan. Not actual browser index-vs-scan timings.
- Tree founder dev.44 hosted Diagnostics (128 completed, no drops): same 283-card initial 1,462.5 ms vs compatible returns 44.8/65.3 ms; four hits 34.5–65.3 ms with zero passes. 14 layout operations reported zero diagnostics. 17 pans 359.3 ms/428 viewport calls, 52 zooms 703.1 ms/324 calls; call-weighted 0.84 and 2.17 ms, not frame intervals or paint. Largest native solve 4,395 ms of 4,675.9 ms; #534 owns solver transport.

## Remaining integrated verification (#460)

- [ ] Actual retained memory and resource lifetime under repeated project/module transitions, including persistent Pixi backend caches and Tree's soft 12,000-node eviction threshold; no claim of byte limits.
- [ ] Comparable frame-gap/paint and main-thread blocking metrics; matched Tree index-vs-scan browser workload where practical. No matched pre-change Tree browser baseline was provided.
- [ ] Remaining hosted/direct-file, large horizontal/vertical, visual/keyboard/locale/theme/narrow, context recovery and other integrated checks not demonstrated by the accepted child recordings. Reuse child evidence; do not reopen accepted work without concrete regressions.

These checks remain explicitly unperformed here and transferred to #460, not marked as passed. #534 is independent. The historical [pre-closeout scope](https://github.com/geneograph-team/geneograph-prototype/issues/533#issuecomment-7244834061) and original Git history retain the temporary Canvas2D implementation decisions. This documentation-only PR proposes canonical integration and archival subject to founder approval; independent strict OpenSpec CLI validation is still required if not available to the connected agent.
