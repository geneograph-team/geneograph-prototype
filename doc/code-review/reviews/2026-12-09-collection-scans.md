# Full-collection scan removal (#694) - 2026-12-09

Measured removal of six read-side full-collection scans from the #309 Stage 3 review. Each item was timed and counted before and after on the same local build, browser and data. Parity was checked against the previous algorithm.

| Field | Value |
| --- | --- |
| Date | 2026-12-09 |
| Agent | Local workspace agent |
| Base | `4f396bc` on `default` |
| Workload | Stress Test project (6,481 people, 1,950 families, 19,453 events), plus disposable in-memory synthetic evidence: 400 mapped places on half the events, 300 sources and 6,481 person source links. Nothing was committed. |
| Method | Disposable counters wrapped the global helpers. Times are `performance.now()` for synchronous calls in the built app, one cold run plus warm repeats, English UI, light theme, desktop viewport. |

## Results

| Item | Before | After | Change |
| --- | --- | --- | --- |
| Archive Sources search (300 sources) | 870 ms warm; 1,717 project link scans; 30,510 `getPerson` scans | 280 ms warm; one indexed link derivation; 66 `getPerson` calls | `sources:link-index` read-side index (by source and by target). Person search and connected-record text use the scoped people index. Link mutations keep the live helpers, which see their own pending writes. |
| Archive Sources list | 77 ms; 306 project link scans | 45 ms; one derivation | Connection counts read the same index. |
| Geneograph place picker (400 places) | 560 ms per keystroke; 400 `getPeopleForPlace` scans (even for an empty query) | 3 ms warm, 20 ms cold; one `placeAssociationIndex` read | Places are scored first and only matches read the shared counts. The index counts equal `getPeopleForPlace` (covered by the existing place-count parity test). |
| Board previews (5 boards, 2,000 person nodes) | 5 ms; 2,000 linear `getPerson` scans before the cache check | 0.3 ms; 0 person scans | One lookup per derivation: board people by ID and the board project's people index. Shared by the signature and the SVG. |
| Projects settings save | 2 unclassified invalidations (cover, then name): all retained entries evicted, plus a full insights rescan | 1 typed `projects` commit | Name, description and cover commit together through `markPrototypeProjectsEdited`. The rename and cover dialogs use typed `projects` edits. |
| Related-note update | Owner touched (`updatedAt`, activity, edit) even when only a counterpart backlink was repaired | Owner touched only when its own list changes; a backlink repair is one notes edit | The existing no-op and reciprocal batching were already in place. |
| Route picker, person mode | 4.1 s open; 6,483 route derivations, each scanning all events and people | 0.25 s open; about 13 derivations (visible options only) | Summaries are lazy per shown option. `places:route-events-by-person` indexes events once. |
| Route picker, surname mode (6,481 surnames) | 3.8 s open; 190 ms per surname summary (full surname list sorted for each label) | 0.22 s open; 16 summaries in 4 ms | Surname events come from the same index in canonical order. The label is taken from the surname's first listed person, as the surname list does. |

## Parity evidence

- **Browser.** Checked against the previous algorithms:
  - Source links per source (300) and per target (2,000), including after a live link edit.
  - Place counts (400).
  - Board media signatures (6 boards, including Whiskerfield's linked portraits).
  - Person route events (1,500).
  - Whiskerfield surname events and labels in Russian.
  - No mismatches.
- **Node.** The owner tests now cover:
  - Source link index parity, scoping and replacement (`tests/people/test-project-read-model.cjs`).
  - Route event parity, single derivation, replacement and surname order (`tests/places/test-place-suggestion-people-counts.cjs`).
  - The backlink-only notes edit (`tests/notes/test-notes-bulk-history.cjs`).
  - The single typed settings commit (`tests/shared/test-i18n-foundation.cjs`).

## Limits

- Archive search still spends about 280 ms building per-person search haystacks for every linked person on each keystroke. Caching those haystacks would be a separate provider.
- Opening the route picker still sorts and labels all people (about 0.25 s on 6,481 people).
- Timings come from one machine, so compare them only within this table.
