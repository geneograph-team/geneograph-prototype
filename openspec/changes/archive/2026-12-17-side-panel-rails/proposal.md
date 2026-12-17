## Why

On laptop widths the navigation sidebar and a module's details panel together take about 600 px, which leaves the center view cramped (#911). Each module also has its own » collapse button with slightly different behaviour.

## What Changes

- **Left rail.** Above the tablet breakpoint the navigation sidebar of a module (not the Projects views, which always keep the full sidebar) can fold to a 56 px icon rail. Hovering the rail or tabbing into it opens the full sidebar over the content. Picking a destination closes it. A small pin on the Navigation label row pins or unpins the sidebar.
- **Right rail.** The details panel in Family Tree, People, People review, Albums, Archive, Places and Geneograph folds the same way; Geneograph's rail and peek start below its toolbar, and its old collapse state is removed. The folded rail shows an open button, the selected record's photo or initials, and one icon per panel section with its count. Clicking a section icon opens the panel at that section and expands it. Hovering the rail opens the panel after a short delay; leaving closes it unless a control inside has keyboard focus, or a menu or dialog is open.
- **Quick actions.** The folded details rail also shows the panel's own edit and favourite buttons: Quick edit for a person, Edit and star for a photo, an Archive file, folder or source, Edit for a place, and Edit board, Lock and Show or hide for Geneograph. Each rail button shows the same icon, label and pressed state and runs the panel's own action.
- **Pin replaces ».** The panel's collapse button becomes a pin. The existing "no selection" collapsed states stay as they are.
- **Defaults from the starting width.** Without a saved choice, the left side is pinned when the center keeps at least 760 px with both panels open, and the right side is pinned when the center keeps 760 px with the left side folded. A pin or unpin is saved per side in browser storage.
- **Double-click.** Double-clicking a People row opens the folded details panel. Albums cards and Archive files keep their existing double-click viewer; Family Tree and Places keep their canvas and map gestures.
- **Notes.** The Notes editor keeps its own open and close, because it is a writing surface, but its closed state uses the same 56 px rail: the open button and, for an ordinary note, its star.
- **Unchanged.** Tablet and phone layouts and the guided tour, which always shows the full sidebar.

## Impact

New `src/shared/side-panels.js` and `side-panels.css`; shell tokens in `core/foundation.css`; a pin icon; panel headers in Family Tree, People, People review, Albums, Archive and Places; the tour root; English and Russian strings (Ukrainian falls back to English). No record or project data changes.
