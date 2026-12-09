## Implementation

- [x] Split the six openers into `*State`, `*Markup` and `bind*` helpers with one context object each.
- [x] Replace each opener's top-level `let`s with one state object.
- [x] Point the archive folder-submit test at `bindArchiveCreateFolderSubmit`.
- [x] Describe the opener pattern in `doc/code-style.md`.

## Verification

- [x] No new helper reads a former opener local that it does not destructure (static check of free names).
- [x] Each `bind*` helper in the six files is under 150 lines; openers are 8 to 41 lines.
- [x] Browser A/B against the former build: 57 snapshots of note collections, route menu, Geneograph place picker, archive new folder, Add photos and archive item actions (initial, search, selection, validation, cancel and apply) give identical DOM and records. The only differences are image-load timing (a thumbnail crop style and an upload preview `<img>`), which moved between scenarios across runs.
- [x] The build and the full suite pass.
