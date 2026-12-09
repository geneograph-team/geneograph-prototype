## Context

Each validator declared its indexes, helper closures and per-collection loops in one function body. Draft validation runs on untrusted imports, so any reordering would change the error list users see.

## Decisions

- **Contiguous sections, original order.** Each checker is a contiguous run of the former statements. The orchestrator calls them in the same order, and guards that returned early (an invalid diagram, missing board collections) stay in the orchestrator.
- **One context object.** `validation` (project drafts), `boardValidation`, `sampleCheck`, `noteCheck` and `sampleBoard` carry the values later checkers read. Each checker destructures what it reads and adds what later checkers need.
- **Collection boundaries.** Project drafts: record indexing, project metadata, families, places, references, media and sources, people facts, review records, links and filters, archive folders, notes, archive files and source links; boards are still checked by `validateProjectBoard`. Boards: metadata, canvas, card defaults, record indexing, assets, people, families, appearance defaults, nodes, panels and connections. Sample data follows the same collections.

## Verification approach

The outputs were recorded before the change and compared afterwards:

- A recorder wrapped `validateProjectDraft`, `prepareProjectDraft`, `validateSampleData` and `validateSampleGeneographCollections` in every test context of the full suite: 552 calls, including the GEDCOM import checks, the data-contract cases and the stress fixture.
- A mutation corpus of 55,218 cases deletes, retypes or adds fields across every collection and board shape of the Whiskerfield project, and runs `validateProjectDraft`, `prepareProjectDraft` and `validateSampleData` (with warnings captured in order).

Together they cover about 97% of the lines of the draft and board validators and about 90% of the sample checks.
