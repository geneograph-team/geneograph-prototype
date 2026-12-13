## Why

Issue #874: Delete removed only the panel even when the user had selected the whole group, and locked objects could be deleted.

## What Changes

- A selection box around a whole panel, and Select all, also select the panel's visible, unlocked contents. They show as selected on the canvas and in the items list.
- A click on the panel's border, title or row in the items list selects only the panel, in every tool. Deleting it keeps its contents.
- Delete and Cut skip locked objects, and everything in a locked panel. When nothing in the selection can be removed, a message says to unlock it.

## Decisions

Confirmed by the founder on 2026-12-13: only the selection box and Select all take the group, and Delete and Cut always skip locked objects.

## Impact

Geneograph selection, deletion and cut; English and Russian strings.
