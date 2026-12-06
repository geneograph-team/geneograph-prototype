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
