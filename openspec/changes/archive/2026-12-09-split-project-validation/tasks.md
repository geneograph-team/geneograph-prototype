## Implementation

- [x] Split `validateProjectDraft` into 13 checkers over a `validation` context.
- [x] Split `validateProjectBoard` into 11 checkers over a `boardValidation` context.
- [x] Split `validateSampleData` into 10 checkers, with `validateSampleNote` split into five.
- [x] Split `validateSampleGeneographCollections`, with `validateSampleGeneographBoard` split into six.

## Verification

- [x] Every function in both files is under 200 lines; the longest is 184.
- [x] Mutation corpus (55,218 cases): byte-identical output, including error and warning order.
- [x] Full-suite recording (552 validation calls): identical after normalizing the run's own timestamps and time-based IDs.
- [x] The build, the full suite (89 checks), the project data contract and the GEDCOM checks pass.
