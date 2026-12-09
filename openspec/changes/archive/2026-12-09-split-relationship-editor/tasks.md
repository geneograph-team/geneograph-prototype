## Implementation

- [x] Add `shared/parentage-rules.js`. Move `projectParentCycle` there, and route the editor's parent-edge checks and validation's self-parent checks through it.
- [x] Split `relationship-editor.js` into eight files at declaration boundaries. Update `src/index.html` and the test load lists.

## Verification

- [x] Old and new `validateParentEdge` were compared on 300 random graphs, covering deleted people, people in other projects, missing IDs and loops. All 53,744 results were identical, including titles and messages, for both new and retained edges.
- [x] Detached import validation gives identical results: the 483 recorded GEDCOM parse, map and validation results, plus the stress fixture draft, are byte-identical.
- [x] The relationship parentage, branch parent creation, project data contract, sync, activity, insights and stress fixture tests pass. So do the global load contract, the build and the full suite.
- [x] Apart from the extracted rules, the split files concatenate to the former file.
