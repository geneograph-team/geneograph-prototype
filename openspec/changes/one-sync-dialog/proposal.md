## Why

People, place cards and note stickies each had their own sync review, and there was no way to sync a whole canvas at once (#908). People need one calm place to see everything that differs, review it object by object, or keep one side for many objects together.

## What Changes

- **One Sync dialog.** "Sync canvas with project" lists people, place cards and note stickies together. The left column has search, type tabs with counts, a tick box on each row and the groups To review, Needs a decision, Not linked and In sync (folded). Each row shows its number of differences.
- **One object at a time.** The person review keeps its layout. Places and notes use the same rows: field name, canvas value, a joined → ← pill and project value. The value that will change shows the incoming value with the old one struck through.
- **Several objects at once.** With two or more ticked, Keep canvas or Keep project fills every unpicked field of the ticked objects, including clear relationships between linked people. Nothing is preselected. Unlinked objects and unclear choices are never touched.
- **One Apply, one Undo step** for every object type. A record changed since the review read it blocks Apply until Refresh.
- **Ways in.** A toolbar Sync button shows how many objects have details that differ from their records; relationship differences are only counted inside the dialog. The inspector and context-menu sync actions open the dialog filtered to that object, with a chip and Show all.
- **Unlinking a note asks first.** Make canvas-only on a sticky now confirms, like unlinking a person.
- The separate place and note sync dialogs and their own Undo entries are removed.

## Decisions

Founder decisions (16 Dec 2026): mockup B with multi-select; a wider left column; counts only under names; Selected count in the footer; unlinked objects stay in their own group and bulk never touches them; per-field picks survive a bulk choice; clear relationships between linked people are included in bulk and unclear ones wait; the existing arrows are kept as a joined pill.

## Impact

Geneograph sync review, place and note sync, toolbar, inspector and context-menu entries, history, styles, English, Russian and Ukrainian strings, focused tests and the source map.
