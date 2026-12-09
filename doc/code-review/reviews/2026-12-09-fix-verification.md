# Fix verification review - 2026-12-09

Independent verification of the 49 register findings that fixing agents reported as fixed-pending-verification, for the #703 close-out (part of #701).

| Field | Value |
| --- | --- |
| Date | 2026-12-09 |
| Reviewer | Independent reviewer agent (local checkout) |
| Target | `default` at `464d00a` (local, includes unpushed commits) |
| Scope | CR-008 to CR-015, CR-017 to CR-043 and CR-045 to CR-058; decision input for deferred CR-044 |
| Method | Reading the owning source and the fix evidence; reference scans for removed symbols and selectors; a link and anchor scan; a line comparison of the GEDCOM split; the maintained suite and the catalog check |
| Score | Not scored (see below) |
| Verdict | 49 of 49 verified; 3 new findings |
| Confidence | High for code and checks. Browser behavior rests on founder QA and the fixers' recorded runs |

## Why there is no score

This pass verifies existing fixes against their acceptance checks; it is not a change or baseline review, so the scorecard does not apply. The last scored review is the [2026-12-06 baseline correction](2026-12-06-correction.md).

## Outcome

All 49 findings hold at `464d00a` and are set to `verified`. None was reopened. Each finding's register entry has a dated note with its evidence.

- **CR-049 (critical).** No script that loads before `seed/sample-data.js` uses `sampleData` at top level. The default parameter in `sample-provenance.js` is evaluated lazily. All five seed scripts register after they populate, and the concatenated bundle-order test passes. Founder EN/RU QA (#689) ran the built app.
- **CR-013 and CR-015.** Size limits are met: the orchestrator is 13 lines and the largest stage is 302 lines; the largest dialog unit is 73 lines. A whitespace-normalized line comparison of `5115fc1` shows the mapper moved unchanged. The dialog markup and its `gedcomText` keys are identical.
- **CR-038, CR-039 and CR-045 to CR-051.** The owners match the fix evidence, and no legacy translator (`translateText`, `localizedDataFieldValue`, `RU_DATA`) remains in `src/`.
- **CR-055, CR-057 and CR-058.**
  - A no-op person-dialog save returns before history is pushed.
  - All four tour entry points pass the workspace leave guards.
  - All five board-file ID collections are pattern-checked, and their cross-references resolve to the validated sets.
- **CR-020 to CR-037 (nits).** No removed symbol or selector has a remaining reference, a template-prefix producer or a CSS rule. `localizedSourceCategoryShortLabel` was re-added in `25b565f` with a live consumer, which is intended.

## Checks performed

| Check | Command | Result |
| --- | --- | --- |
| Maintained suite | `npm test` at `3a3ad83`, `464d00a` and `1d94662` (a concurrent #705 cleanup landed during the review; it removes unused code and changes none of the verified behavior) | 88 passed, 0 failed each time |
| Localization catalogs | `node scripts/check-localization-catalog.cjs` | Passed |
| Removed symbols | Word scan of 56 removed functions and handlers over `src/`, `tests/`, `scripts/`, `build/` | 0 references outside ignored `tests/temp/`, except the re-added helper above and an inert `closeTopbarPopoverOnOutside() {}` double in `test-i18n-foundation.cjs` that no production code calls |
| Removed selectors | Scan of 31 retired classes in CSS rules, JS and HTML, plus template-prefix producers | 0 |
| Load order | Top-level `sampleData` use in scripts ahead of `seed/sample-data.js` in `src/index.html` | None |
| Links | Relative links and fragments in maintained Markdown (archives and dated reports excluded) | 348 checked; only the register's own links to removed files failed. They are now plain historical references |
| GEDCOM split | Whitespace-normalized line comparison of `5115fc1^` and `5115fc1` | Every removed line outside the dialog binder reappears |
| `!important` | Count by stylesheet | 77 in total, 36 in `foundation.css` (32 drawer rules and 4 guards), 0 in `resource-picker.css` and `controls.css` |

Not run, and why:
- No browser session. The founder ran the EN/RU QA across every module (#689) and the visual QA in both themes (#698), and the fixers recorded browser runs for CR-015, CR-055 to CR-058. Escape precedence (CR-038) and the tour guard prompt (CR-057) rest on tests with the real handlers and on those recorded runs.
- No `npm run build` and no separate start of `bin/app.js`.
- No repeat of the fixers' byte-identical GEDCOM recording.

## Findings

| ID | Severity | Summary |
| --- | --- | --- |
| CR-059 | Nit | Two floating-menu positioning helpers repeat the same viewport arithmetic (adjacent to CR-041) |
| CR-060 | Minor | The Family Tree spec still describes unsupported direct-file access (adjacent to CR-043) |
| CR-061 | Minor | The board "unknown father" is stored and matched as English name text (adjacent to CR-053) |

## CR-044 recommendation

Accept the risk (`wontfix`, founder decision); do not fix or withdraw. The early state write keeps the composing text in state, so a rerender that rebuilds the field does not lose what the user typed. Search refreshes stay suppressed until composition ends. The only remaining path is an unrelated background rerender during composition, which would filter by the text already visible in the field. Nobody has reproduced it, and EN/RU input rarely composes. The register entry carries the full reasoning and keeps the reopen trigger.

## Limits

These are static reads of the owning code, plus the maintained Node checks. Behavior in the browser was not re-observed by the reviewer. The localization findings were verified against the owners after the legacy engine was removed (#680), not against the code each fix originally changed.

## Next review queue

1. CR-061 board placeholder through Tree sync and `.ggboard` round-trip (run the path, not only read it).
2. CR-060 and the application-diagnostics direct-file wording.
3. CR-059 when the `shared-actions.js` owner split (#708) touches menus.
