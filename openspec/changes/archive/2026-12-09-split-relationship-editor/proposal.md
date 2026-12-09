## Why

`relationship-editor.js` (5,240 lines) mixed relationship UI, add-person possible matches and family mutation rules. Parent-edge rules also lived in two places: the editor checked new edges for self-parentage and loops, while `core/validation.js` checked imported and board families for self-parentage and parent cycles.

## What Changes

- `src/shared/parentage-rules.js` becomes the one owner of parentage rules, used by both the relationship editor and detached project and board validation. It holds `isSelfParentage`, `collectParentageReachable`, `parentageEdgeIssue` (the ordered per-edge checks) and `projectParentCycle` (whole-graph cycle detection, moved from validation; Geneograph tree review also uses it).
- The editor maps each rule to its existing localized message.
- `relationship-editor.js` is split into eight files by owner. The planning and application seam and family-write rollback move unchanged.

## Non-goals

No change to messages, check order, new-edge versus retained-edge semantics, biological-parent rules or validation errors.
