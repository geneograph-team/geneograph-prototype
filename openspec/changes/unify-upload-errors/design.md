## Decisions

- `createUploadErrorLog()` keeps entries `{ key, name, reason, phase }`. Preparation rejections are keyed by file name, size and modification time, so a repeated rejection is listed once and a later successful preparation of the same file removes it. Commit failures are a separate phase replaced on each commit attempt, so preparation rejections stay truthful after a partial commit.
- Entries leave on Dismiss, a successful retry of that file, or when the dialog closes (the log belongs to the dialog session). Removing an unrelated staged draft keeps them.
- `renderUploadErrors()` renders one alert with a count heading (named entries) or a general heading, and one row per entry with the escaped file name and reason. Shared styling lives in `shared/controls.css` with status-error tokens rather than a category accent.
- The Geneograph image picker keeps its own per-selection rules and avatar-specific messages and renders through the same box without Dismiss.
