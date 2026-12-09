## Implementation

- [x] Move the nine nested functions of `solveElkTree` to named top-level stages over a `solver` context.
- [x] Split `buildElkTreeGraph` into seven stages and `inlineElkTreePartnerships` into three.
- [x] Move the ten nested functions of `refineElkTreeCentering` to top-level helpers and split its passes into four stages.
- [x] Split `geneoTreeImportPreview` into seven stages over a `previewBuild` context.

## Verification

- [x] `solveElkTree` is 150 lines, `refineElkTreeCentering` 114 and `geneoTreeImportPreview` 20.
- [x] Full-suite recording (734 layout and preview calls): identical after normalizing timestamps, time-based IDs and timing fields.
- [x] Browser layout hashes for Whiskerfield (16 layouts) and the stress fixture (8 layouts) are identical before and after.
- [x] Layout test time and browser cold/warm layout time match before and after.
- [x] The build and the full suite (89 checks) pass.
