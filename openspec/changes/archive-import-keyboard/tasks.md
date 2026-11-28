# Tasks and verification

- [x] Implement shared import feedback, sequential/bounded preparation and commit yields, and bounded transient staging derivatives in Albums, Archive and shared photo picker.
- [x] Preserve current Archive location after folder creation.
- [x] Implement immediate workspace keyboard ownership, directional navigation, Enter preview/folder and existing guarded selection routes.
- [x] Add focused keyboard, progress, preview ownership and import-outcome regressions.
- [x] Execute new keyboard and upload-staging assertions plus existing Archive presentation assertions against actual source in an isolated JavaScript harness with Node VM/DOM/IntersectionObserver test doubles. Checks cover initial ownership, layout switch, list/grid directions and bounds, Image routing, independent controls, edit-guard path; progress counts and restoration, 32-preview cap, stale encode and URL release, mixed Archive outcomes, destination rejection and retained desktop selection. Actual folder-create submit handler also passed with a different selected parent, unchanged current location/search and no refresh on failed creation. Syntax checks on changed scripts.
- [ ] Native Node suites/localization catalog and real browser QA: both preparation and confirmed commit progress including paint opportunity, add-more/remove/cancel, mixed and partial failures, original assets, captured destinations/linking, large high-resolution image batches and shared picker forms. Measure per-file commit/final-render costs and compare before/after; per-file canonical notifications deliberately retained, no measured reduction claimed.
- [ ] Verify current-folder and different-parent folder creation with existing filters/history and success feedback.
- [ ] Keyboard-only real browser matrix for all three layouts after entry, switch, folder open, result refresh, preview close; variable grid widths, first/last/empty, edit guards, nested controls, scroll/focus, narrow, EN/RU, light/dark, hosted/direct-file. No actual browser QA claimed.
- [ ] Founder acceptance and canonical spec consolidation/archive.

## Updated scope verification

Matched Edge imports used 158 distinct File objects per module, each 3,200 x 2,400 and 53,431 encoded bytes, generated from the same synthetic JPEG. Historical samples loaded the four import/preparation scripts from 55cb551 in the same hosted app and viewport. Times below are median milliseconds over three runs. Preparation ends when the Add control is ready. Confirmation includes commit, final render and modal close.

| Module | Preparation before → after | Confirmation before → after | End-to-end before → after | Edit notifications before → after |
| --- | ---: | ---: | ---: | ---: |
| Albums | 466 → 450 | 1,952 → 340 | 2,418 → 783 | 159 → 10 |
| Archive | 43 → 2,947 | 3,188 → 255 | 3,231 → 3,202 | 158 → 10 |

Archive performed 158 strict bitmap inspections during preparation and zero at confirmation. The comparison shows reduced commit work and similar end-to-end time, with native bitmap validation still dominating. Albums kept its faster dimension check after the all-bitmap trial increased preparation time. Page-wide long-task time medians were 1,182 → 392 ms for Albums and 90 → 99 ms for Archive. In an additional instrumented pair, synchronous mutation notification time was 3.4 → 0.5 ms for Albums and 2.2 → 0.1 ms for Archive. Final synchronous render was 11.6 → 16.2 ms and 89.7 → 94.0 ms, respectively. These are single-run screen-render wall times. The phase timings include scheduler and browser variation.

Hosted English desktop and narrow direct-file Russian/light Edge verified immediate progress DOM, 158 successful imports with a corrupt file rejected, original Archive byte retention, bounded notifications, no Archive bitmap revalidation at commit, Albums List/Grid directional focus and Enter at original resolution, search-input ownership and on-demand Grid focus hydration. Desktop hit testing confirmed that the sticky Albums header stays above loaded scrolling previews. Archive Details rendered shared derivatives on desktop and mobile and reused the same derivative in Icons on desktop. Deterministic tests covered strict signature validation and metadata reuse, bounded staging mounts and cancellation, batched Archive notification and partial outcomes, retained Albums keyboard selection, Archive navigation/folder creation, project contract, typed mutations, read model, Diagnostics and locale startup.

Remaining founder checks include independent high-resolution scans, mixed PDF/DOCX at scale, browser paint and assistive announcements, the full guarded-edit/focus matrix, and folder creation with filters/history in a real browser. The synthetic runs use identical encoded image data, so they do not establish cold decode costs for a varied real library.
