# Family Tree Stress Test — temporary GEDCOM fixture (#446)

> **INTERNAL QA ONLY — REMOVE BEFORE OPEN USER TESTING.** This replaces the #381 synthetic ancestor project, not Whiskerfield. The founder explicitly approved bundling this pseudonymized dataset for temporary QA. Generic names and fixed date shifts do not make it anonymous; removing files later does not erase Git history. Never add the original genealogy or unshifted export.

## Dataset

- 6,481 people, 1,950 nonempty families, 7,237 recorded GEDCOM date lines. The source had 13 additional empty, unreferenced FAM records; they contain no relationships or events and are omitted.
- Data-only classic script: `src/seed/family-tree-stress-data.js` (approved shifted-date GEDCOM). Expected SHA-256 for the generated UTF-8 file: `2fa531ef68a941f12ca7075b35b029422b7b2f05000f2a19c8744a1211f1fad6` (LF).
- Names are generic; original names, locations, notes, source citations, media, and contact information are not included.
- Default focus is the first exported person, Person 2573 (`p-family-tree-stress-person-1`), with shifted birth date 4 April 1999.
- Multiple partnerships, incomplete ancestry, broad sibling groups and repeated family contexts replace the previous complete binary pedigree. Separate small synthetic layout cases continue to test precise geometry.

## Loading

The project card advertises 6,481 people before loading. Opening it for the first time uses the existing GEDCOM parser, mapper and detached canonical validator. Only complete validated collections are installed; the importer derives timeline events. No network fetch, second project creation, or additional dependency. Reopening preserves edits. Fully reload after changing the fixture.

## Geneograph Canvas QA (#529)

After first opening **Stress Test**, open Geneograph and the **Canvas QA** collection.

| Board | Person cards | Image objects | Links |
| --- | ---: | ---: | --- |
| QA 0100 — Sparse | 100 | 20 | Sparse |
| QA 0200 — Sparse | 200 | 40 | Sparse |
| QA 0200 — Dense | 200 | 40 | Dense |
| QA 0500 — Dense | 500 | 100 | Dense |
| QA 1000 — Dense | 1,000 | 200 | Dense |

The 200-person pair has identical object geometry, people and media; the dense board adds visual links. Each board includes a family from the approved fixture with a partner connection and shared child rail, long manual crossing routes, mixed link styles, cropped images, overlapping shapes, notes, drawings, a panel and a board-local place. Synthetic visual links assert no genealogical relationship. Eight separate project photo records reference existing bundled Whiskerfield JPEG files; no copied image bytes or Whiskerfield person, place, album or evidence links.

The complete detached draft is validated before publication. Reload to reset; reopening preserves edits. Use the same board and sequence across builds for matched measurements; begin with the 200-card pair. Actual object counts include the extra images and other objects. Boards stay within current editable-board count limits (2,000 nodes, 4,000 links); larger 2,000/5,000-person workloads remain separate. First activation includes GEDCOM mapping and fixture construction/validation, not just board rendering.

## Verification

Run `node tests/family-tree/test-family-tree-stress-fixture.cjs`, `node tests/projects/check-gedcom-import.cjs`, `node tests/projects/check-project-data-contract.cjs` and `node scripts/check-localization-catalog.cjs`. Check real browser first-open timings, both Tree orientations, focus/navigation and incomplete ancestry, People directory, switching to Whiskerfield and reopening with edits, local and hosted HTTP(S). Node timings are not browser layout timings.

## Mandatory removal before open user testing

The founder decides when the fixture is no longer required and owns the removal (9 December 2026, #309). Keep it intact for internal QA until that decision; removal is not part of the completed refactoring.

- [ ] Delete `src/seed/family-tree-stress-data.js`, `src/seed/family-tree-stress-test.js` (including generated QA boards and photo records) and their script tags in `src/index.html`. Keep the existing Whiskerfield JPEGs.
- [ ] Remove `p-family-tree-stress` metadata and lazy-count special case from `src/seed/sample-data.js`.
- [ ] Remove the first-open hook from `src/shared/project-navigation.js` and any fixture-specific catalog entries if present in `locales/{en,ru}/`.
- [ ] Remove `tests/family-tree/test-family-tree-stress-fixture.cjs`, this guide, dedicated OpenSpec requirement, and temporary references in `README.md`, `AGENTS.md`, `doc/source-map.md` and `tests/README.md`.
- [ ] Verify no technical project or data is present in the distributed build. Run core validation and browser smoke tests over supported HTTP(S).
- [ ] Review and document removal in the release PR; do not remove general People adapter fixes or shared importer functionality.
