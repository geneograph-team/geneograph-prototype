## Implementation

- [x] Record baseline results: 483 parse, map, report and outcome results from the maintained GEDCOM checks, plus the 6,481-person stress fixture draft, all serialized.
- [x] Split `gedcom-import.js` into nine files by responsibility. Update `src/index.html` and the tests' load lists.
- [x] Extract the mapper into a context and six stages (CR-013). The orchestrator is 13 lines, the context 253 and the largest stage 302.
- [x] Split the dialog binder into units under 120 lines (CR-015). The largest unit is 73 lines.

## Verification

- [x] The recorded results are byte-identical before and after.
- [x] The maintained GEDCOM, activity, insights and stress fixture tests, the global load contract, the catalog check, the build and the full suite pass.
- [x] Browser A/B check of the previous and new dialog binders on the same scenario: file errors, preview, folder staging and removal, download start, stop, resume and finish (with a stubbed downloader), and an invalid file. All eight recorded states are identical. A new import with a matched folder photo commits and shows the result view.
