## Why

Issue #879: link marks on the canvas followed different rules. A person card had an optional dot that reported only the link, a place card had a red dot that could not be turned off, and a linked note had none.

## What Changes

- One canvas setting, Show link indicators, covers person cards, place cards and stickies. It is off by default, also on the sample canvas.
- Each object can follow the canvas, show or hide its indicator, one by one or for a selection.
- All types use one mark with four states: canvas only, linked, different and link needs attention.
- Person cards also show when their facts differ from Family Tree, by the comparison of the existing review.
- The Family Tree link indicator field of person cards is removed. Files that contain it open without it.

## Impact

Canvas and object appearance records, validation, the sample canvas, the scene and Pixi cards, the canvas and object inspectors, image exports.
