## Module boundaries

The importer files load in this `src/index.html` order, as classic scripts with no new global state:

| File | Owns |
| --- | --- |
| `gedcom-parse.js` | Limits, `GedcomImportError`, byte decoding and CONC repair, line parsing, date and period grammar |
| `gedcom-media.js` | Attachment references, photo identity and consolidation, implicit portrait verification, local folder matching, online photo downloads |
| `gedcom-evidence.js` | Imported text and rich-text evidence, citation URLs and identities, full place keys |
| `gedcom-map.js` | Place consolidation, the mapping orchestrator and its stages, draft metadata |
| `gedcom-commit.js` | Detached validation and publication of a mapped draft |
| `gedcom-place-rules.js` | Place lookup plans and verified geocoder match rules |
| `gedcom-place-matching.js` | Session-local automatic matching jobs, diagnostics and status |
| `gedcom-report.js` | Import report, outcomes, warnings and attachment summaries |
| `gedcom-import-dialog.js` | The import dialog and the result view |

## Mapping stages

`mapGedcomImportWithDiagnosticsBody` creates one context with `createGedcomMapContext`, which holds the mapper state, caches and node readers. The stages then run in the former order:

1. `gedcomMapRecords`
2. `gedcomMapFamilyLinks`
3. `gedcomMapEvidence`
4. `gedcomMapAttachments`
5. `gedcomMapUnusedNodes`
6. `gedcomFinishMap`

A stage publishes values that later stages need, such as `linkSource` and the attachment report, onto the context. Readers still mark consumed nodes in `used`, and every stage keeps its cooperative `checkDeadline` calls.

## Dialog units

`openImportModal` renders the markup from `gedcomImportDialogMarkup` and builds one `gedcomImportDialogState`. It then binds handlers that delegate to these units:

- File reading
- Folder staging and removal
- Preview refresh
- Download start, stop and progress coalescing
- Submission

Each staging step still takes a new revision, so stale asynchronous results cannot apply.

## Tests

Tests load the importer through `tests/projects/gedcom-files.cjs`, which reads the file list from `src/index.html`.
