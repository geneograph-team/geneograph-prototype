## Why

Geneograph used zoom to transfer presentation between mounted DOM/SVG and PixiJS. Large boards incurred bursts of DOM creation and paint around detail thresholds. The WebGL2 upgrade to PixiJS 8.23.0 passed the founder's build and browser QA.

## What changes

Use retained Pixi views for passive board objects and connector strokes. Keep native controls for active editing, focus, and source preparation when needed. Reuse the board camera, spatial queries, scene frame, relationship routes, and shared derivative leases. Keep the existing renderer available during migration acceptance and keep export independent of interactive zoom.

## Capabilities

- Modified capability is shared scene presentation.
