# Verification

## Matched input runs

Edge 158 headless, Windows, direct file, 1440 × 1000 at DPR 1. Each run warmed the board at 70%, sent twenty alternating wheel events and four zoom-button clicks through the browser input protocol, then waited for settlement. The baseline was the existing pre-edit bundle. The candidate was a fresh local build. Three repeats per board. Callback gaps measure time between animation callbacks, not frames per second.

| Board | Metric | Baseline | Candidate |
|---|---|---|---|
| Whiskerfield (32 objects) | p95 callback gap | 7.0 ms | 7.0–7.1 ms |
| Whiskerfield | p99 / maximum gap | 7.1–13.8 / 13.9–27.7 ms | 7.1 / 7.1–13.9 ms |
| Whiskerfield | ownership changes per run | 2 | 0 |
| Whiskerfield | maximum mounted DOM cards | 17 | 17 |
| QA 1000 Dense (1,323 objects) | p95 callback gap | 7.1 ms | 7.0–7.1 ms |
| QA 1000 Dense | p99 / maximum gap | 7.2–48.6 / 69.3–76.4 ms | 7.2–48.6 / 48.6–69.4 ms |
| QA 1000 Dense | long tasks across three runs | 6 | 6 |
| QA 1000 Dense | ownership changes per run | 6 | 0 |
| QA 1000 Dense | maximum mounted DOM cards | 43 | 43 |

An earlier candidate raised the dense p95 to about 28 ms. Removing an inherited text-size write from the camera frame restored the baseline range. The candidate keeps detailed person cards native. It transfers Marker silhouettes to Pixi when ready. The measured editing-scale workload did not require a separate density simplification policy.

## Browser behavior and automated verification

- Whiskerfield showed decoded derivatives at Full, Short, Compact, Identity and Thumbnail. At 14%, six portraits were ready and the cache had generated seven jobs since initial board load. At 10%, Label released all six leases. Turning Semantic zoom off restored Full at 10% while the zoom stayed at 10%. Snapshot markup continued using the full image path.
- Passed 19/20 Geneograph suites and 19/23 Tree suites. The direct PNG test's dialog readiness assertion and four Tree failures also reproduced using pre-change source from cd96620. The Tree failures are display settings palette, renderer focus fixture, parental selector fixture missing escapeHtml, and settings sidebar palette. The new semantic regression, zoom publication, scene visibility, Pixi, scene stabilization, editor responsiveness, data contract, localization, build and strict OpenSpec validation passed.
- Founder visual and interaction acceptance remains pending. The headless benchmark covers one editing-scale gesture workload. A separate #603 comparison, broader dense-scale sweeps, disabled-mode benchmarks, long-running memory sampling, printing, and manual WebGL recovery were not performed.

## Reconciliation with `#608` PixiJS-first cutover

- Semantic zoom now executes on the unified PixiJS-first retained scene (`geneograph-pixi-scene`) with the legacy interactive HTML/SVG viewport renderer retired (`#608`). Person-card detail stages (`full`, `short`, `compact`, `identity`, `thumbnail`, `label`, `marker`), board-level Semantic zoom toggle persistence, full-detail export independence, and shared portrait derivative leasing remain active and verified by `tests/geneograph/test-semantic-zoom.cjs` and `tests/geneograph/test-pixi-renderer.cjs`.
- Low-zoom image nodes (`detail === 'marker'`, `<15%` zoom) render high-contrast theme-aware placeholders in both Light and Dark themes (`paintImageBackground` / `getImagePlaceholderPalette`) and restore authored image appearance at readable detail.
- Portrait and image derivative leases now validate resolved source identity/revision, complete portrait crop (`zoom`, `centerX`, `centerY`, `rotation`) and project-photo region geometry, and live scene ownership across same-board Undo/Redo remounts.
- **Accepted & deferred scope:** Founder accepted visual QA and live WebGL context loss/restoration without data loss. Further threshold calibration, optimization, broad benchmarking, and WebGPU/Canvas2D screening are explicitly deferred by Founder decision for `#608` closeout. Final Founder acceptance QA closes both `geneograph-semantic-zoom` and `geneograph-pixi-scene` for archiving.
