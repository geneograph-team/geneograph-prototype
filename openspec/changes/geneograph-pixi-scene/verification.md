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
