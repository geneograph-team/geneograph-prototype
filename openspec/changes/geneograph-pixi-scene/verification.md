# Verification

The PixiJS 8.23.0 prerequisite passed the founder's build and browser QA. The migration build, 20 Geneograph regression scripts, and strict OpenSpec change validation passed locally. The tests cover retained card and portrait identity, derivative crop mapping and release, rich-text readiness, connector label painting, scene admission, zoom publication, editing history, and direct export.

## Founder browser QA

1. On QA 1000 Dense, sweep and reverse from 6–30% zoom, including about 16%. Keep several card names and portraits in view and check that they update in place. Record a matched Detailed trace against the accepted upgrade. Compare passive HTML mounts, Pixi rebuilds, and callback gaps.
2. On Whiskerfield, verify Short and Full card fields, rich notes, place and panel labels, image crop and opacity, and connector dates. Edit one of each. Exercise connection drawing, family junctions, crop Cancel and Apply, and Undo/Redo.
3. Tab to the board keyboard entry, use the arrow keys to reach an item, and press Enter to reach its existing controls. Verify EN/RU and both hosted and direct-file builds, including SVG and PNG exports at low zoom.
4. Switch boards while images are loading. Test interrupted graphics acceleration and verify that project data and controls recover.

Manual browser fidelity, matched performance, and graphics recovery are pending. Native editing overlays, resource fallback, and the legacy renderer remain available for this acceptance pass.
