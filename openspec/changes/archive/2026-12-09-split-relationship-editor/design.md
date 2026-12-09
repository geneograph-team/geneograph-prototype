## Parentage rules owner

`parentageEdgeIssue(parentId, childId, graph, { allowExisting })` returns the first broken rule. The checks run in this order:

1. `missing-person`
2. `person-unavailable`: missing, deleted, or in another project.
3. `self`
4. `already-connected`: new edges only.
5. `descendant-cycle`
6. `ancestor-cycle`

The editor supplies the live graph: `getPerson`, the active project, `hasParentChildRelationship` and the existing parent and child lookups. It maps each issue to the former title and message keys. `collectAncestorIds` and `collectDescendantIds` remain as wrappers for the sibling checks.

Validation keeps its error text. Its family self-parent and board-file self-parent checks call `isSelfParentage`, and both cycle checks call the shared `projectParentCycle`.

## Relationship files

The relationship files load in this order, in place of the former file:

| File | Contents |
| --- | --- |
| `relationship-editor.js` | Vocabularies, the add-person relationship block, managed partner events, person creation |
| `relationship-rules.js` | Lookups, parent-edge and partner validation, warnings |
| `relationship-family-choices.js` | Parent family options and selectors |
| `relationship-mutations.js` | `planParentChildFamilyConnection`, `applyParentChildFamilyPlan`, snapshot and restore, connections |
| `relationship-add-person.js` | Add-person intent, identity checks and commit |
| `relationship-possible-matches.js` | Add-person possible matches and side cards |
| `relationship-unlink.js` | Unlink mutations and family commits |
| `relationship-dialogs.js` | Manage, unlink and edit dialogs |

`shared/parentage-rules.js` loads after `shared/relationships.js`, before validation and the editor. Tests read the former file through `tests/people/relationship-files.cjs`.
