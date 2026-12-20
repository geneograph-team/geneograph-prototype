## Why
Formatted notes on the canvas were drawn as pictures of their page copy (#1078). The pictures were scaled to the zoom and the canvas was drawn at 1.5 times a standard screen and shrunk, so note text looked blurry next to the editor and to notes written on the canvas.

## What Changes
Draw formatted notes as canvas text in the board fonts, laid out by the export projection, and draw the canvas at the screen's own pixel density.

## Impact
Geneograph canvas rendering of formatted notes and text items, and the export fonts, which now also load when a formatted note is drawn. Note content, links and Sync are unchanged.
