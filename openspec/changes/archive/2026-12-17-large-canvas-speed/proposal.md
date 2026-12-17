## Why

Large canvases still paused on group moves, Undo, Redo and Select all after #975, and every Undo step kept a whole copy of the canvas (#1014).

## What Changes

- Lines are drawn in batches by canvas area, so a change redraws only the batches near it (#1009).
- Background project checks wait while the person drags, pans or zooms (#1010).
- A selection of 300 or more objects and lines shows one frame around it; its lines get no outline of their own (#1011).
- With Semantic zoom on, lines below 15% zoom are drawn solid and without arrowheads (#1012). Cards already lose detail through Semantic zoom.
- Undo keeps only its newest step as a whole canvas; older steps are shrunk to their differences when the page is idle (#1013).

## Decisions

Founder (17 Dec 2026): record the five suggestions under one umbrella and build all of them.

## Impact

`geneograph-pixi.js`, `geneograph-history-selection.js`, `project-insights.js`, Geneograph pointer, viewport and place picker callers, renderer and wheel tests.
