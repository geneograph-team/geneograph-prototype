## Owners

| Former file | New files, in load order |
| --- | --- |
| `shared-actions.js` | `project-covers.js` (dates, names, covers, cover photo picker), `project-navigation.js` (continuation, activation, module navigation, start-page list), `project-actions.js` (rename, cover, delete dialogs, project menu), `anchored-menus.js` (menu positioning, dismiss lifecycle, page-size control, mobile sheets), `project-create.js`, `modals.js`, `toasts.js`, `rich-text.js` (`escapeHtml`, small text helpers, rich text), `central-note-records.js` |

## Load safety

The file splits at top-level declaration boundaries, in the original order, so concatenating the nine files reproduces it, apart from file headers and boundary blank lines. The top-level statements are literals, a `WeakMap`, three capture-phase `document` listeners in `anchored-menus.js` that call functions declared in the same file, and the final `normalizeCentralRuntimeData()` and `readProjectContinuation()` calls, whose functions load earlier. So no load-time reference changes.

## Tests

`tests/shared/shared-actions-files.cjs` returns the concatenated source. The five tests that loaded or sliced the former file read it, so their slices and assertions are unchanged.
