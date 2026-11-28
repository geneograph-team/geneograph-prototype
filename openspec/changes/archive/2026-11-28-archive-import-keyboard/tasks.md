# Tasks and verification

- [x] Implement shared import feedback, sequential/bounded preparation and commit yields, and bounded transient staging derivatives in Albums, Archive and shared photo picker.
- [x] Preserve current Archive location after folder creation.
- [x] Implement immediate workspace keyboard ownership, directional navigation, Enter preview/folder and existing guarded selection routes.
- [x] Add focused keyboard, progress, preview ownership and import-outcome regressions.
- [x] Execute new keyboard and upload-staging assertions plus existing Archive presentation assertions against actual source in an isolated JavaScript harness with Node VM/DOM/IntersectionObserver test doubles. Checks cover initial ownership, layout switch, list/grid directions and bounds, Image routing, independent controls, edit-guard path; progress counts and restoration, 32-preview cap, stale encode and URL release, mixed Archive outcomes, destination rejection and retained desktop selection. Actual folder-create submit handler also passed with a different selected parent, unchanged current location/search and no refresh on failed creation. Syntax checks on changed scripts.
- [ ] Native Node suites/localization catalog and real browser QA: both preparation and confirmed commit progress including paint opportunity, add-more/remove/cancel, mixed and partial failures, original assets, captured destinations/linking, large high-resolution image batches and shared picker forms. Measure per-file commit/final-render costs and compare before/after; per-file canonical notifications deliberately retained, no measured reduction claimed.
- [ ] Verify current-folder and different-parent folder creation with existing filters/history and success feedback.
- [ ] Keyboard-only real browser matrix for all three layouts after entry, switch, folder open, result refresh, preview close; variable grid widths, first/last/empty, edit guards, nested controls, scroll/focus, narrow, EN/RU, light/dark, hosted/direct-file. No actual browser QA claimed.
- [x] Founder acceptance and canonical spec consolidation/archive.

## Updated scope verification

Matched Edge imports used 158 distinct File objects per module, each 3,200 x 2,400 and 53,431 encoded bytes, generated from the same synthetic JPEG. Historical samples loaded the four import/preparation scripts from 55cb551 in the same hosted app and viewport. Times below are median milliseconds over three runs. Preparation ends when the Add control is ready. Confirmation includes commit, final render and modal close.

| Module | Preparation before → after | Confirmation before → after | End-to-end before → after | Edit notifications before → after |
| --- | ---: | ---: | ---: | ---: |
| Albums | 466 → 450 | 1,952 → 340 | 2,418 → 783 | 159 → 10 |
| Archive | 43 → 2,947 | 3,188 → 255 | 3,231 → 3,202 | 158 → 10 |

Archive performed 158 strict bitmap inspections during preparation and zero at confirmation. The comparison shows reduced commit work and similar end-to-end time, with native bitmap validation still dominating. Albums kept its faster dimension check after the all-bitmap trial increased preparation time. Page-wide long-task time medians were 1,182 → 392 ms for Albums and 90 → 99 ms for Archive. In an additional instrumented pair, synchronous mutation notification time was 3.4 → 0.5 ms for Albums and 2.2 → 0.1 ms for Archive. Final synchronous render was 11.6 → 16.2 ms and 89.7 → 94.0 ms, respectively. These are single-run screen-render wall times. The phase timings include scheduler and browser variation.

Hosted English desktop and narrow direct-file Russian/light Edge verified immediate progress DOM, 158 successful imports with a corrupt file rejected, original Archive byte retention, bounded notifications, no Archive bitmap revalidation at commit, Albums List/Grid directional focus and Enter at original resolution, search-input ownership and on-demand Grid focus hydration. Desktop hit testing confirmed that the sticky Albums header stays above loaded scrolling previews. Archive Details rendered shared derivatives on desktop and mobile and reused the same derivative in Icons on desktop. Deterministic tests covered strict signature validation and metadata reuse, bounded staging mounts and cancellation, batched Archive notification and partial outcomes, retained Albums keyboard selection, Archive navigation/folder creation, project contract, typed mutations, read model, Diagnostics and locale startup.

Remaining founder checks include independent high-resolution scans, mixed PDF/DOCX at scale, browser paint and assistive announcements, the full guarded-edit/focus matrix, and folder creation with filters/history in a real browser. The synthetic runs use identical encoded image data, so they do not establish cold decode costs for a varied real library.

## §4a shared validation follow-up

Aligned Albums, Archive and the photo pickers on one File-keyed validator. The shared path checks the caller's accepted format and size, the actual signature and format boundaries, browser load success, and positive dimensions. It reuses the inspection result at confirmation and releases temporary URLs on success or failure. Archive and Albums retain original storage, existing progress and batched notifications. Staged previews can still create bitmaps for generation through the shared runtime.

### Matched Edge samples against 3d83566

The baseline served the pinned import scripts on the same hosted app. Each result is the median of three samples, in milliseconds, from file selection through modal close. The 158-file batch used the earlier 3,200 × 2,400 synthetic JPEG reused across independent File objects. The second batch used 24 independently encoded 6,000 × 5,900 JPEGs, 35,662,726 bytes total. A deliberate 250 ms preview observation window in the second batch was excluded from elapsed totals.

| Workload and module | Preparation before → after | Confirmation before → after | End-to-end before → after |
| --- | ---: | ---: | ---: |
| 158 images, Albums | 471 → 349 | 363 → 244 | 826 → 580 |
| 158 images, Archive | 3,169 → 300 | 247 → 402 | 3,392 → 710 |
| 24 larger scans, Albums | 1,672 → 558 | 71 → 174 | 1,743 → 864 |
| 24 larger scans, Archive | 5,660 → 190 | 328 → 156 | 5,988 → 340 |

Medians are taken per phase and may not add to the median total. Both versions recorded 10 scoped invalidations for 158 images and two for 24. The baseline Archive allocated a bitmap for every image validation. The new validator allocates zero bitmaps, and the harness observed zero or one staged bitmap starts per module during the larger batch's preview window. Page-wide long-task time medians for the 158-image batch were 438 → 308 ms in Albums and 99 → 116 ms in Archive. The larger batch measured 1,014 → 530 ms and 189 → 227 ms, respectively. These page-wide metrics include preview, render and other browser work. Confirmation remains variable and can overlap staging cleanup or final rendering.

### Corruption and picker checks

Edge native load and explicit image decode displayed the generated JPEG, PNG and WebP truncations that the pinned bitmap check rejected. The new validator rejected the tested tail, mid-file and header-only truncations, empty files and a mismatched JPEG/PNG type. It accepted valid JPEG, PNG and WebP through both import entry points. Hosted and direct-file Edge passed the portrait, project cover and shared photo-picker upload checks, plus a typed Blob draft matching the GEDCOM attachment entry contract. Automated regressions passed for Albums, Archive, upload staging, GEDCOM, project data, typed mutations, Diagnostics and localization.

JPEG and PNG require the expected terminal marker within the final 64 KiB. WebP checks its declared RIFF length against the file. This catches the tested truncation cases while leaving browser-tolerated internal damage possible even when the container boundaries are present. Unusual JPEG/PNG trailers longer than the scan window can be rejected. At the time of these measurements, founder acceptance on independent real scans remained pending.


## Founder acceptance — 28 November 2026

Founder explicitly accepted and requested closure of #512 and archival of this change. Implemented changes are on default at 41e31c3b (initial import and keyboard work), 3d835663 (extended scope), and d1f735d3 (shared validation refinement); archive reviewed against 1c3969e7. The earlier unchecked verification items and historical timing comparisons above remain historical evidence; acceptance does not assert that additional checks were run.

Final matched Edge medians against 3d83566: 158-image Albums 826 → 580 ms, Archive 3,392 → 710 ms; 24 independently encoded larger scans Albums 1,743 → 864 ms, Archive 5,988 → 340 ms. Validation no longer requires a bitmap per image; scoped notifications remain 10 and two respectively. Browser-tolerated internal damage may remain undetected, and unusual JPEG/PNG trailers exceeding the 64 KiB boundary window may be rejected. These are accepted limitations of the documented shared policy, not comprehensive corruption detection or browser memory/paint guarantees.

No additional native tests, independent real-collection timing, full mixed PDF/DOCX stress, assistive technology/paint, complete guarded-edit/focus matrix or browser folder/filter/history checks were performed during this documentation-only closeout. Prior reported checks remain as recorded. Founder acceptance closes this work without asserting those remaining checks passed. Revisit only if new defects or regression evidence warrant it. Canonical specifications now own the final behavior; the dated archive preserves the historical delta and evidence.
