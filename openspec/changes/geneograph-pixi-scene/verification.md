# Verification

The PixiJS 8.23.0 prerequisite passed the founder's build and browser QA. The migration build, 20 Geneograph regression scripts, and strict OpenSpec change validation passed locally. The tests cover retained card and portrait identity, derivative crop mapping and release, rich-text readiness, connector label painting, scene admission, zoom publication, editing history, and direct export.

## Founder browser QA

1. On QA 1000 Dense, sweep and reverse from 6–30% zoom, including about 16%. Keep several card names and portraits in view and check that they update in place. Record a matched Detailed trace against the accepted upgrade. Compare passive HTML mounts, Pixi rebuilds, and callback gaps.
2. On Whiskerfield, verify Short and Full card fields, rich notes, place and panel labels, image crop and opacity, and connector dates. Edit one of each. Exercise connection drawing, family junctions, crop Cancel and Apply, and Undo/Redo.
3. Tab to the board keyboard entry, use the arrow keys to reach an item, and press Enter to reach its existing controls. Verify EN/RU and both hosted and direct-file builds, including SVG and PNG exports at low zoom.
4. Switch boards while images are loading. Test interrupted graphics acceleration and verify that project data and controls recover.

Manual browser fidelity, matched performance, and graphics recovery are pending. Native editing overlays, resource fallback, and the legacy renderer remain available for this acceptance pass.

## Review follow-up

Person cards now patch existing name and detail text nodes and retain the background. The active portrait lease survives temporary Marker and Label stages while the card remains visible. The runtime uses fixed-density Pixi Text with the app's Inter-first font stack for simple text and skips board-wide bitmap prewarming on that path.

The Detailed recorder now separates actual HTML mounts by cause, new Pixi views, destruction, child rebuilds, and in-place detail updates. It records the running PixiJS version and estimates owned photo and rich-text texture bytes. That estimate excludes the renderer, font textures, and driver allocations.

Repeat the dense-board zoom and reversal workload at the same viewport and device pixel ratio. Compare actual mounts and child rebuilds with the retained detail patches. Inter MSDF assets, visual typography parity, native scroll settlement measurements, and browser acceptance remain open.

## Image and typography follow-up

Moves and resizes now retain the image view, Sprite, mask, and ready texture. Resize waits until pointer settlement to request a new derivative. A decoded replacement is assigned to the existing Sprite before the old lease is released. Connector moves rebuild only batches whose strokes changed.

Medium and SemiBold board atlases were generated from Inter 4.1 with msdf-bmfont-xml 2.8.0. Their packaged script is loaded locally on board entry and includes both PNGs as data URLs for direct-file use. PixiJS 8.23.0 loaded both manifests in a deterministic check, including a mixed Latin, Polish, Russian, and Ukrainian label. Browser quality and fallback typography remain subject to founder QA.

Rich text invalidates on content, geometry, effective font and color, theme, or language changes. Higher settled zoom tiers reuse the original styled SVG and publish the replacement atomically. The old ready texture survives preparation.

For a matched A/B recording, open the rebuilt app normally, then repeat the same workload with the query parameter geneoWorldRenderGroup=1. The latter enables one render group for the Pixi world. Compare the same board, viewport, DPI, zoom path, and drag length. Record image geometry patches, connector batches rebuilt, text fidelity, and worst scene passes. Zoom settlement skips redundant CSS assignments while native scroll remains authoritative. Its measured write cost still needs browser comparison.

## Image lifecycle fix (Phase A)

Separated geometry/paint invalidation (`GeneoPixiRenderer.markNodesDirty` defaults `invalidateMedia` to `false`) from image source/crop invalidation (`invalidateMedia: true` on crop apply, image replacement, and WebGL context restoration). Added `hasReadyTexture()` and `textureKey()` checks on retained `createPortraitTarget` instances, preserved `radius === 0` vs rounded stencil masks cleanly (`sprite.mask = null` before teardown), retained ready image `portrait` targets across view rebuilds (including Undo/Redo node replacement), and gated HTML hiding (`data-geneo-canvas-card` / `data-geneo-canvas-overlay` and passive unmount) behind actual Pixi coverage (`geneoImageHasPixiCoverage`) while syncing attribute state at the end of `geneoPresentSceneVisibilityBody`.

Replaced/failing image sources now clear obsolete Pixi textures and record categorical privacy-safe fallback reasons in `scene.imageMediaState` (plus `pixiImageReady`, `pixiImageFallback`, `pixiImagePending`, and `pixiImagePrematureHideBlocked` counters in Detailed `Geneograph` traces) instead of retaining stale images or retrying derivative generation on every geometry tick. Deterministic regressions in `tests/geneograph/test-pixi-renderer.cjs` and `tests/geneograph/test-semantic-zoom.cjs` plus all 20 Geneograph suites, diagnostics tests, localization catalog check, and `npm run build` passed. A targeted headless browser check on `http://localhost:8000` confirmed continuous Mackerelton image rendering on the Whiskerfield board across move/reverse, resize/reverse, crop Cancel/Apply, Undo/Redo, and 8%-6%-5% -> 43% zoom reversals with zero HTTP/console errors; direct JS runtime queries were unsupported in the sandbox worker, so matched Founder browser QA (including `imageMediaState` telemetry and `file://` direct opening) remains open.

## Stages 1 + 2: GPU images, MSDF typography, and HTTP-only serving

**P0 root cause and compatibility decision:** Under direct `file://` opening of `bin/index.html`, the opaque (`null`) origin causes both 2D `<canvas>.toBlob()` in `src/shared/portrait-thumbnails.js` and WebGL2 `texImage2D` in PixiJS to throw `SecurityError` on static relative sample photos (`./assets/photos/*.jpg`). That drove 97% of images into `mediaNativeFallback` (`decode-failed`) and prevented `pixiImageGeometryPatches` from recording updates on Pixi-owned views. With Founder approval (6 December 2026), direct `file://` compatibility for `bin/` is dropped in favor of serving `bin/` over HTTP(S) (for example `npm run serve:bin` -> `http://127.0.0.1:8000/`). `mediaPreviewLocalSource` now rejects `file:` URLs cleanly while preserving `blob:`, `data:image/`, and same-origin `http:`/`https:` URLs, and `AGENTS.md`, `README.md`, `doc/design-document.md`, and `doc/source-map.md` were updated to match.

**Stage 1 & Stage 2 implementation:**
- **Batching-friendly portrait/image masking (`src/modules/geneograph/geneograph-pixi.js`):** `createPortraitTarget` omits `PIXI.Graphics` stencil masks when `radius === 0` and the scaled sprite fits within `0.5px` of node bounds, attaching a `rect` or `roundRect` stencil mask only when `radius > 0` or `cover` overflows, and detaching cleanly on revert or `clear()`.
- **Person-card isolation & honest diagnostics (`src/modules/geneograph/geneograph-scene.js`, `src/core/application-performance.js`):** Person-card avatar failures remain on Pixi with initials instead of setting `mediaNativeFallback`. Diagnostics now separates `pixiImageMarker` from `pixiImageReady` (`hasReadyTexture() === true`).
- **Eager MSDF preload & crispness (`src/modules/geneograph/geneograph-pixi.js`):** `preloadBoardFontAssets()` starts loading and decoding the Inter 4.1 Medium/SemiBold MSDF atlases in parallel with `app.init()`, reducing cold double-builds; `roundPixels: true` is enabled on card labels (`BitmapText` / `Text`) and connection edge labels alongside the `foundation.css` font stack and resolution multiplier.

**Verification:**
- `tests/geneograph/test-pixi-renderer.cjs` (including unmasked `radius === 0`, overflow mask attach/detach, `pixiImageMarker` vs `pixiImageReady`, `pixiImageGeometryPatches > 0`, person portrait failure retention, eager MSDF preload, EN/RU Whiskerfield glyph coverage, and `roundPixels`), `tests/geneograph/test-semantic-zoom.cjs` (`mediaPreviewLocalSource`), all 20 `tests/geneograph/test-*.cjs`, `tests/diagnostics/test-application-performance.cjs`, `tests/archive/test-archive-thumbnails.cjs`, `tests/albums/test-upload-staging.cjs`, `node scripts/check-localization-catalog.cjs`, and `npm run build` passed.
- Localhost headless Chrome verification against `http://127.0.0.1:8000/` (`pixiVersion: 8.23.0`) exported a Detailed `Geneograph` Diagnostics recording (`257` samples, `0` dropped, `0` console/HTTP errors across 19 `./assets/photos/*.jpg` fetches): `pixiMsdfReady: 2`, `pixiImageReady` reached `2` on Whiskerfield (with `"Archibald at the workshop"` added) and `2` on `QA 0500 — Dense`, `pixiImageFallback: 0`, `pixiImageMarker: 0`, and `totalImageGeomPatches: 16` across Mackerelton resize gestures; zoom sweep (53%, 107%, 180% max) showed crisp portraits and typography. Stage 3 (P2: `geneoWorldRenderGroup` A/B evaluation, cold render & native scroll optimization) and Founder browser QA remain open.

## Stage 3: Typography sampling, cold readiness, passive mounts, scroll settle & A/B render-group benchmark

**Implemented changes (`feature/migrate-renderer` over `9bbbf41`):**
- **Typography sampling & MSDF quad fidelity (`src/modules/geneograph/geneograph-pixi.js`):** Disabled per-glyph vertex rounding (`roundPixels: false`) on MSDF `BitmapText` to prevent glyph spacing/stroke distortion at non-integer scales while retaining `roundPixels: true` + `autoGenerateMipmaps: true` on `PIXI.Text` (weight-800 titles, non-MSDF scripts, connection edge labels) and `PIXI.ImageSource({ autoGenerateMipmaps: true, scaleMode: 'linear' })` on rich-text snapshots.
- **Cold MSDF readiness & pre-init deferral (`src/modules/geneograph/geneograph-pixi.js`, `src/modules/geneograph/geneograph-scene.js`):** `ensureReady()` races `preloadBoardFontAssets()` against a 250 ms cap alongside `app.init()` so `owner.boardFonts` attaches before frame 1 (`pixiMsdfReady: 2` immediately, eliminating cold MSDF rebuilds). `geneoPresentSceneCards()` defers passive HTML admission during WebGL `initializing` (retaining immediate fallback on failure/context loss) and skips mounting new passive HTML `<img>` cards for pending non-fallback board images while preserving `geneoImageHasPixiCoverage` protection for already-mounted fallback/pinned HTML cards.
- **Bounded LRU offscreen rich text (`src/modules/geneograph/geneograph-pixi.js`):** Retains up to 16 offscreen `richTextViews` within the 48 MB `richTextBytes` budget, reusing textures on pan/zoom reversal and releasing all on context loss, board switch, or `dispose`.
- **Native scroll settlement (`src/modules/geneograph/geneograph-runtime.js`, `src/modules/geneograph/geneograph-editor-core.js`):** `finishGeneographZoom()` clears `zooming` before calling `settleGeneographZoomCamera()` and skips the duplicate post-flush `frame.request()` when the settle pass already published synchronously; `applyGeneographZoomToDom()` skips redundant `captureGeneographViewport()` writes when unchanged.

**Automated verification (all passed after Stage 3 code edits):**
- All 20 `tests/geneograph/test-*.cjs` (including extended regressions in `tests/geneograph/test-pixi-renderer.cjs` and `tests/geneograph/test-semantic-zoom.cjs`), `tests/diagnostics/test-application-performance.cjs`, `tests/archive/test-archive-thumbnails.cjs`, `tests/albums/test-upload-staging.cjs`, `node scripts/check-localization-catalog.cjs`, `npm run build`, and `node scripts/generate-build-info.cjs bin/build-info.js` (`1.6.1-dev.160`, revision `9bbbf41`).

**Matched A/B world render group benchmark (`Whiskerfield` + `QA 1000 — Dense`, headless Chrome, PixiJS `8.23.0`):**

| Metric | Run A (`?geneoWorldRenderGroup=0`, `1.6.1-dev.160-9bbbf41`) | Run B (`?geneoWorldRenderGroup=1`, same `bin/app.js` build after local restart reset `bin/build-info.js`) |
| --- | --- | --- |
| Samples / dropped | 376 / 0 | 310 / 0 |
| `pixiMsdfReady` (min / max) | 2 / 2 | 2 / 2 |
| `sceneHtmlPassiveMounts` / `pixiCardRebuilds` | 0 / 5 | 0 / 0 |
| `pixiImageReady` max / `Fallback` / `Marker` / `Patches` | 20 / 0 / 0 / 32 | 20 / 0 / 0 / 24 |
| `scenePass` p50 / p95 / max | 1.2 ms / 7.5 ms / 202.0 ms (`n=258`) | 1.3 ms / 9.6 ms / 210.3 ms (`n=185`) |
| `QA 1000 — Dense` (`>=30` cards) `scenePass` p50 / p95 / max | 5.2 ms / 8.5 ms / 8.7 ms (`n=59`) | 5.4 ms / 11.2 ms / 13.0 ms (`n=57`) |
| `QA 1000 — Dense` `pixiRender` p50 / p95 / max | 1.8 ms / 3.7 ms / 4.4 ms (`n=59`) | 1.8 ms / 4.2 ms / 5.3 ms (`n=57`) |
| `zoomSettle` p50 / p95 / max | 2.0 ms / 4.9 ms / 5.5 ms (`n=29`) | 1.6 ms / 6.3 ms / 8.7 ms (`n=46`) |

**Decision:** Keep `worldRenderGroup = false` as the default (with `?geneoWorldRenderGroup=1` retained for diagnostics/experimentation), because dynamic card/edge streaming on `QA 1000 — Dense` triggers render-group instruction-list rebuild overhead (`scenePass` p95 `11.2 ms` vs `8.5 ms` and `zoomSettle` p95 `6.3 ms` vs `4.9 ms`). Side-by-side Founder visual inspection of MSDF vs HTML typography, EN/RU & Light/Dark checks, remaining interaction/backend screening, and legacy interactive renderer cutover remain open under `#608`.

## Legacy interactive renderer cutover

Following Founder QA acceptance of Stage 3 visual quality (`9bbbf41` / `e134c57`), the PixiJS-first cutover retired the legacy interactive HTML/SVG viewport renderer (`src/modules/geneograph/geneograph-scene.js`, `src/modules/geneograph/geneograph-editor-view.js`, `src/modules/geneograph/canvas.css`, `src/modules/geneograph/geneograph-pixi.js`):
- **World render groups hard-disabled:** `GeneoPixiRenderer.ensureReady()` instantiates `owner.world` with `{ isRenderGroup: false }`, keeps `owner.worldRenderGroup = false`, removes the `?geneoWorldRenderGroup=1` query override, and exposes `worldRenderGroup` in `GeneoPixiRenderer.getStatus()`.
- **Retired legacy viewport DOM/SVG fallback & overscan:** Removed `GENEO_SCENE_OVERSCAN`, `GENEO_CARD_OVERSCAN_LIMIT`, `GENEO_EDGE_OVERSCAN_LIMIT`, `GENEO_EDGE_CANVAS_ENTER`, `GENEO_EDGE_CANVAS_EXIT`, `geneoUseDenseEdgeCanvas()`, `geneoEdgeZoomMode()`, `geneoCardZoomTier()`, `data-geneo-canvas-card`, `data-geneo-edge-hydrating`, `scene.cardTier`, `data-geneo-card-tier`, passive offscreen `near` card/connector overscan admission, and full-viewport `scene.canvasUnavailable` / `scene.edgeCanvasUnavailable` HTML/SVG passive fallback loops.
- **Zero passive HTML media or rich-text fallback:** Eliminated `mediaNativeFallback` (`geneoUseNativeMediaFallback` / `geneoClearNativeMediaFallback`) and replaced failed image HTML fallbacks with an in-canvas Pixi unavailable-image placeholder (`syncImageFallback` keyed by `scene.imageMediaState`). Plain `text`/`sticky` blocks render directly in Pixi via `buildRichTextFallback` using preloaded Inter 4.1 MSDF `BitmapText` without passive DOM admission; formatted rich-text blocks release `nativeOnly` and fall back to Pixi plain text if `htmlToImage` is missing, SVG capture/decode fails, or rich-text memory budgets reject allocation (`view.failed = true`), raising rich-text rasterization to 2x–4x (up to `4096px`).
- **Crisp panel & edge typography + simplified scene loops:** Expanded MSDF `boardFontFamily` coverage to include panel titles (`weight: 800` -> SemiBold 600 MSDF), multiline plain text (`\n`/`\r`), and connector date labels (`syncEdgeLabels`), raised non-MSDF `PIXI.Text` fallback resolution (`>= 3x` with mipmaps), removed `geneoConnectorStrokeRuns` and its 4-run cap in `geneoConnectorCanvasPlan`, and replaced O(n²) visible-node filtering in `geneoPresentSceneCards` with a single O(n) pass.
- **Preserved native overlays & export:** Preserved native active/pinned selection handles, inline rich-text editors, image crop controls, `.geneo-scene-keyboard-proxy`, localized `.geneo-scene-graphics-status` unavailability/context-loss status banner (`geneoUpdateSceneGraphicsStatus`), and independent full-detail SVG and direct-canvas PNG export (`src/modules/geneograph/geneograph-export.js` via `renderGeneographObject({ snapshot: true })`, `renderGeneographConnectors(null, { publish: false })`, `syncGeneographPersonCardTextFit()`, and export-only `geneoDrawFallbackPerson()` / `geneoDrawFallbackCard()`).
- **Updated references:** Reconciled `doc/source-map.md`, `openspec/specs/shared-scene-presentation/spec.md`, and `openspec/changes/geneograph-pixi-scene/tasks.md` (keeping Founder QA / graphics-recovery task open).

**Remaining limitations:**
1. **Deferred stress & optimization pass:** Broad stress testing (`QA 1000 — Dense`, `QA 5000`) and post-cleanup performance optimization are explicitly deferred until after legacy cleanup review.
2. **Graphics-unavailable / WebGL recovery live UI:** `.geneo-scene-graphics-status` unavailable & context-loss behavior is covered by targeted VM tests (`tests/geneograph/test-pixi-renderer.cjs`, `tests/geneograph/test-scene-stabilization.cjs`); live browser QA with blocked/lost WebGL2 context remains pending Founder QA.
3. **Host/WebGPU coverage:** PixiJS uses WebGL2 only (`preference` unchanged); WebGPU backend evaluation and an interactive post-cutover browser smoke pass remain open.
