# GEDCOM import module review - 2026-12-06

Batch 1 review of [gedcom-import.js](https://github.com/geneograph-team/geneograph-prototype/blob/2ab3c1717255f479d2d43f419b28f09ca4cb4e22/src/modules/projects/gedcom-import.js), the first file in the approved largest-files-first track. Review only: no source was changed.

| Field | Value |
| --- | --- |
| Date | 2026-12-06 |
| Reviewer | Independent review agent (lead) |
| Head | `08e35ad` on `default`, clean tree |
| Scope | 5,014 lines, 240 KB, parser + mapper + photo pipeline + place matching + commit + import dialog |
| Method | Structural read, function inventory, targeted range review, module regressions |
| Score | **78/100** |
| Verdict | Healthy with remediation |
| Confidence | Medium |

## Why this score

The module is disciplined where it matters: canonical records go through `prepareProjectDraft`, indexes replace repeated scans, a cooperative deadline exists, limits are explicit, and the main regression check passes. It loses points for a 1,393-line mapper that makes review and unit testing impractical, a 441-line dialog binder, a misleading timeout path, and one maintained test that no longer runs.

## Scorecard

| Dimension | Weight | Score | Weighted | Note |
| --- | ---: | ---: | ---: | --- |
| Correctness and regression safety | 30 | 3.5 | 26.25 | Clear invalid-input guards; full edge matrix not re-derived |
| Data integrity and project scoping | 15 | 3.5 | 13.125 | Detached draft, project IDs, canonical references preserved |
| Architecture, ownership and load order | 15 | 2 | 7.5 | One file owns six separable concerns |
| Performance boundaries | 10 | 3 | 7.5 | Indexed lookups and deadline; sequential photo downloads |
| Code standards and hygiene | 10 | 3 | 7.5 | Good naming and comments; oversized units |
| Localization and accessibility | 10 | 3 | 7.5 | Strings localized; dialog accessibility not re-verified |
| Test proportionality | 5 | 3 | 3.75 | Strong end-to-end coverage, but one check is broken |
| Documentation and OpenSpec sync | 5 | 3.5 | 4.375 | GEDCOM capability spec is detailed and current |
| **Total** | **100** | | **77.5** | |

## What holds up

- The module boundary is real: parse -> map -> commit, exposed as diagnostics-tracing wrappers with a plain call path behind each.
- Mapping builds indexes (`peopleByXref`, `familiesByXref`, `places`, `media`, `sources`) instead of rescanning collections; the four `.find()` calls in the mapper operate on small node child lists, not populations.
- Rich text is decoded into a plain body plus a small Delta allowlist; the comment at line 1187 states imported HTML is never inserted into a document. This matches the required import boundary.
- Empty and invalid imports fail explicitly: no people throws a typed error (line 2987), and the detached draft is validated before commit.
- Cooperative deadline checks are distributed through the long loops.
- Attachment limits are explicit and cumulative: 500 files, 200 MiB total, 20 MiB per file, plus per-request timeout and abort wiring.

## Findings

Full entries are in the [findings register](../findings-register.md).

| ID | Severity | Summary |
| --- | --- | --- |
| CR-013 | Major | `mapGedcomImportWithDiagnosticsBody` is a 1,393-line monolith (lines 1,706-3,098) |
| CR-014 | Minor | Mapping deadline reuses the parse budget and the "took too long to parse" message |
| CR-015 | Minor | `openImportModal` is 441 lines and mixes five UI phases |
| CR-016 | Minor | `test-gedcom-matching-status.cjs` fails to load after helper extraction |

The mapper carries roughly twenty pieces of mutable state plus a dozen nested closures. It spans people, names, families, events, citations, sources, notes, media, places and container creation. The check suite compensates with a 157 KB end-to-end fixture, which protects behavior but cannot isolate a stage.

The new test failure is not a runtime defect: `showGedcomImportResult` (source line 4,998) calls `gedcomImportCleanNotice` (line 4,503), but the test slices source from the later function and runs it in a VM context that never defines the earlier helper. The check silently stopped covering matching-status reporting.

## Opportunities

1. **Bounded-concurrency photo downloads.** Downloads are sequential; up to 500 attachments with a 10-second request timeout each. Bounded concurrency (for example three in flight) with serialized byte/count accounting would shorten large imports, but it changes provider load and cancellation timing. Measure first, and only after CR-013 makes the pipeline testable.
2. **One ID sequencing helper.** Eleven constructions repeat `projectId + '-<kind>-' + (collection.size + 1)`. They are currently correct because creation order and map sizes stay aligned; a shared allocator would remove that implicit coupling. Behavior-preserving.
3. **Explicit mapping context.** CR-013 should pass one context object between extracted stages instead of fourteen closure variables, which also makes stage-level tests cheap.

## Verification performed

| Check | Result |
| --- | --- |
| `node --check src/modules/projects/gedcom-import.js` | Passed |
| `node tests/projects/check-gedcom-import.cjs` | Passed in 1 s |
| `node tests/projects/test-gedcom-multilingual-matching.cjs` | Passed |
| `node tests/projects/test-gedcom-matching-status.cjs` | Failed to load: `gedcomImportCleanNotice is not defined` (CR-016) |
| Function inventory | 100 functions; largest 1,393, 441, 103, 92 lines |

Not performed: a full 6,481-person import in the running app, build, browser QA, performance timing, or an exhaustive security audit of the rich-text path. Function lengths are heuristic brace-balanced measurements.

## Limits

- Static review plus maintained checks; no runtime import was exercised.
- The mapper was read in targeted ranges, not line by line at all 1,393 lines.
- The attachment and portrait-recovery pipelines were skimmed for lifecycle and limits, not re-derived.

## Next

Continue Batch 1 with `validation.js`, then `shared-actions.js`. CR-016 is a quick fix that restores a check before the mapper extraction begins; CR-013 is the structural work and needs its own approved change with behavior-preserving verification.
