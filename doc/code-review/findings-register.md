# Findings register

Canonical list of code-quality findings. The register is live: fixing agents update status and evidence here; dated reports in [reviews/](reviews/) stay immutable. Process, severity definitions and scoring are in [README.md](README.md).

**Unresolved findings:** 3 - 0 critical, 0 major, 2 minor, 1 nit (3 open). **Verified findings:** 56. **Wontfix:** 1 (CR-044). **Withdrawn:** 1 (CR-001, corrected 2026-12-06).

**Fix verification (2026-12-09, #703).** All 49 fixed-pending-verification findings were verified at `464d00a`; see the [verification report](reviews/2026-12-09-fix-verification.md). The review recorded three new adjacent findings, CR-059 to CR-061. Their fixes are now recorded; they remain fixed-pending-verification. The founder accepted CR-044 as a known risk (`wontfix`). #309 and #701 are closed following founder QA; issue closure does not imply a new independent verification run.

**Localization close-out (2026-12-08, #691).** The localization migration is done (#667–#678) and the legacy engine is retired (#680). CR-017, CR-039, CR-040 and CR-045–CR-054 carry a close-out note; they were verified in #703. Index locations that pointed at the removed `runtime.js` now point at the current owners. Open and pending findings outside localization are tracked in the #309 sub-issues #692–#698.

## Status legend

`open` - recorded, unclaimed. `claimed` - a fixing agent took it. `fixed-pending-verification` - fix reported, awaiting reviewer confirmation. `verified` - closed by the reviewer. `withdrawn` - the finding is not supported once the full rendered path is inspected; keep the evidence for traceability. `wontfix` - founder accepted the risk. `deferred` - valid, out of current scope. `superseded` - replaced.

## Findings index

| ID | Severity | Area | Status | Location | Summary |
| --- | --- | --- | --- | --- | --- |
| CR-001 | - | Accessibility | withdrawn | `src/shared/controls.css:147` | Withdrawn: the `app-search-field` wrapper supplies the focus-within border |
| CR-002 | Minor | Documentation | verified | `README.md:101` | README repeated a superseded "local agents must not use Git" rule |
| CR-003 | Minor | Documentation | verified | `openspec/config.yaml:4` | OpenSpec context claimed the project has no build step |
| CR-004 | Minor | Documentation | verified | `README.md:105`, `README.md:111`, `doc/browser-geocoder-setup.md:70` | Three links targeted renamed design-guide anchors |
| CR-005 | Minor | Documentation | verified | `doc/design-document.md:3` | Design guide described settlement filtering as "being verified" after #349 closed |
| CR-006 | Major | OpenSpec contract | verified | `openspec/specs/gedcom-import/spec.md:76` | Requirement had no scenario and failed strict validation |
| CR-007 | Minor | OpenSpec hygiene | verified | `openspec/specs/*/spec.md` | 16 specs failed `--strict` on long-requirement warnings; policy was undecided |
| CR-008 | Minor | CSS cascade | verified | `src/core/foundation.css:3474`, `src/shared/resource-picker.css` | 99 `!important` declarations invert normal cascade ownership |
| CR-009 | Minor | Standards enforcement | verified | `tests/shared/test-global-load-contract.cjs` | No check protects the shared-global load contract or formatting |
| CR-010 | Minor | Security/maintainability | verified | `src/shared/rich-text.js:3`, `doc/code-style.md` | 223 raw `innerHTML` sinks rely on convention-only escaping |
| CR-011 | Nit | Diagnostics | verified | `src/modules/geneograph/geneograph-person-dialog.js:532` | Bare `console.error(error)` without module context |
| CR-012 | Minor | Documentation links | verified | `doc/project-data-contract.md:18` | Link targets a requirement anchor renamed to include burial facts |
| CR-013 | Major | Architecture | verified | `src/modules/projects/gedcom-map.js:112` | Import mapper is a 1,393-line monolith |
| CR-014 | Minor | Diagnostics | verified | `src/modules/projects/gedcom-map.js:130` | Mapping deadline reuses the parse budget and message |
| CR-015 | Minor | Maintainability | verified | `src/modules/projects/gedcom-import-dialog.js:87` | Import dialog binder is 441 lines |
| CR-016 | Minor | Test integrity | verified | `tests/projects/test-gedcom-matching-status.cjs:8` | Matching-status check fails to load after helper extraction |
| CR-017 | Minor | Localization ownership | verified | `src/localization/i18n.js` | Independent startup preference resolution and conflicting storage keys |
| CR-018 | Minor | Documentation | verified | `doc/code-review/roadmap.md`, `doc/code-style.md` | Accepted Stage 0 and implemented i18next foundation not reflected in owning docs |
| CR-019 | Nit | GEDCOM import | verified | `src/modules/projects/gedcom-import-dialog.js` | Redundant attachment status clearing and visibility assignment |
| CR-020 | Nit | Family Tree CSS | verified | `src/modules/family-tree/tree-workspace.css:1461` | Retired canvas-status selectors |
| CR-021 | Nit | Tree/People integration | verified | `person-editor.js`, `relationship-*.js`, `tree-view.js` | Four unreachable render fallbacks and constant return |
| CR-022 | Nit | Family Tree helpers | verified | `src/core/state-tree-core.js:476` | Unused currentTreePeople wrapper and four test source boundaries |
| CR-023 | Nit | Tree diagnostics | verified | `src/modules/family-tree/tree-performance.js:7` | Unused treePerf.valid alias |
| CR-024 | Nit | Archive helpers | verified | Archive file model, controls, library, navigation, create dialogs and sources | Twelve unreferenced wrappers/formatters |
| CR-025 | Nit | Albums CSS | verified | Albums library, photo workspace and inspector stylesheets | Retired sort, album-action and inspector selectors |
| CR-026 | Nit | Archive CSS | verified | Archive library and inspector stylesheets | Retired filter, mobile action, preview and title/relation selectors |
| CR-027 | Nit | Notes helpers and CSS | verified | Notes browser, model, search/dialogs and stylesheet | Unreferenced wrappers, retired board cleanup and picker styles |
| CR-028 | Nit | Places helpers and CSS | verified | Places filters, record helpers and stylesheets | Unreferenced review/date helpers and retired selectors |
| CR-029 | Nit | People helpers | verified | People directory, filter, person editor and relationship editor | Unreferenced superseded date, fact and relationship helpers |
| CR-030 | Nit | People CSS | verified | People directory-detail and profile stylesheets | Retired avatar/profile CTA and resource/action wrappers |
| CR-031 | Nit | Projects CSS | verified | `src/core/foundation.css` | Unreferenced project insights empty-state rule |
| CR-032 | Nit | Geneograph helpers | verified | Controls, inspector, model and tree-review model | Five unreferenced modal, layer, collection and review helpers |
| CR-033 | Nit | Geneograph CSS | verified | Inspector, editor chrome, library, canvas and Albums responsive stylesheets | Retired inspector, sidebar, library tile and shape selectors |
| CR-034 | Nit | Core/shared date and relationship helpers | verified | Tree state, genealogy dates and shared relationships | Five unreferenced wrappers |
| CR-035 | Nit | Shared resource picker | verified | `src/shared/resource-picker-records.js` | Three superseded record adapter helpers |
| CR-036 | Nit | Product tour | verified | `src/features/product-tour/product-tour.js:889` | Unreferenced first-visible target helper |
| CR-037 | Nit | Publish CSS | verified | `src/modules/publish/publish.css:846` | Retired chart connector style |
| CR-038 | Major | Overlay interaction | verified | `src/shared/modals.js:44`, `src/shared/filter-interactions.js:1134` | Modal capture Escape closed parent modal before dismissing active floating menu or open combobox |
| CR-039 | Major | Localization boundary | verified | `src/shared/filter-fields.js:439`, `src/shared/filter-interactions.js:709,793` | Shared filter options translated authored record and surname labels without UI-only scoping |
| CR-040 | Minor | Localization boundary | verified | `src/shared/toasts.js:28` | Toast helpers retranslated already-localized or authored strings and lacked a migrated actions label boundary |
| CR-041 | Minor | Shared controls | verified | `src/shared/anchored-menus.js:48`, `src/shared/resource-picker.js:232`, `src/shared/inspector-sort.js:705` | Repeated floating menu viewport positioning across sort and page-size menus |
| CR-042 | Minor | Read model/performance | verified | `src/shared/media-and-album-model.js:130`, `src/shared/project-read-providers.js:88` | Album counts, previews and selected membership rescanned collections instead of using a scoped index |
| CR-043 | Minor | OpenSpec contract | verified | `openspec/specs/media-previews/spec.md:20` | Media-previews spec promised unsupported direct-file application directory sources |
| CR-044 | Minor | Shared search/IME | wontfix | `src/core/app-shell.js:779` | Investigation: intermediate IME composition updates `state[stateKey]` while suppressing render (`test-shared-search-input.cjs` contract) |
| CR-045 | Major | Localization boundary | verified | `src/modules/projects/projects-view.js:643,942`, `src/shared/project-actions.js:49` | Project settings cover-only save committed localized sample text to canonical records; inline rename lacked sample-session provenance |
| CR-046 | Major | Async/resource lifecycle | verified | `src/modules/albums/person-photo.js:8,722` | Photo-picker `uploadToken` reset to `0` on reopen and skipped invalid/oversized selections |
| CR-047 | Major | Popover lifecycle | verified | `src/features/product-tour/product-tour.js:1030,1144` | Product Tour still referenced deleted `closePlacesFilterOnOutside` and `closeTopbarPopoverOnOutside` handlers |
| CR-048 | Major | Localization boundary | verified | `src/localization/sample-provenance.js` (`localizedNoteBodyText`), `src/modules/notes/notes-model.js` | Notes fallback/Quill regressed localized sample editing and `localizedNoteBodyText` matched `RU_DATA` by project alone |
| CR-049 | Critical | Initialization / seed provenance | verified | `src/localization/sample-provenance.js`, `src/seed/seed-notes-records.js` | Eager `typeof sampleData` threw bundle TDZ `ReferenceError`; all 12 seeded notes lacked initial provenance |
| CR-050 | Major | Localization boundary / records | verified | `src/core/state-tree-core.js` (`resolvePlaceInputValue`), `src/shared/date-and-place-fields.js` | Selecting a localized sample Place saved the localized text, which matched no canonical name and created a duplicate Place |
| CR-051 | Major | Localization boundary | verified | `src/shared/date-and-place-fields.js` (place combobox, geocoder results) | Place options, selections and geocoder results passed names through legacy `localizedDataFieldValue` value translation |
| CR-052 | Minor | Localization boundary / search | verified | `src/shared/person-name-helpers.js` (`personSearchHaystack`) | Sample search aliases covered only the composed full name, so a single localized name part did not match |
| CR-053 | Minor | Localization boundary | verified | `src/shared/person-name-helpers.js`, `locales/*/people.json` | "Unknown father" placeholder was matched by English name text and stayed English in Russian |
| CR-054 | Minor | Localization boundary / Insights | verified | `src/shared/project-insights.js` (`resolveInsightEventLabel`, `makeInsightFinding`) | Canonical finding summaries localized event labels in the current UI language; presentation relied on English-text→key maps |
| CR-055 | Major | Records / Geneograph | verified | `src/modules/geneograph/geneograph-person-dialog.js` (`saveGeneographPersonModalDraft`) | Unchanged person dialog save rewrote both vitals, stored UI-language date text and dropped unedited address/cause |
| CR-056 | Minor | Async export consistency | verified | `src/modules/geneograph/geneograph-export.js`, `geneograph-board-files.js` | PNG/SVG exports could mix board revisions across awaits; board file read metadata after awaits |
| CR-057 | Major | Unsaved edits / navigation | verified | `src/features/product-tour/product-tour.js` (`startGeneoProductTour`) | Product tour entry bypassed workspace leave guards and dropped unsaved settings, Archive and Albums edits |
| CR-058 | Major | Security / board files | verified | `src/modules/geneograph/geneograph-board-files.js` (`validateGeneographBoardFile`) | Imported `.ggboard` identifiers reached editor markup unescaped; a crafted file ran script |
| CR-059 | Nit | Shared controls | fixed-pending-verification | `src/shared/anchored-menus.js` (`positionAnchoredActionMenu`) | Two floating-menu positioning helpers repeat the viewport clamp and above/below arithmetic |
| CR-060 | Minor | OpenSpec contract | fixed-pending-verification | `openspec/specs/family-tree/spec.md:200` | Family Tree spec still describes behavior under unsupported direct-file access |
| CR-061 | Minor | Localization boundary / Geneograph | fixed-pending-verification | `src/modules/geneograph/geneograph-relative-picker.js:480`, `geneograph-model.js:1933` | Board "unknown father" is stored as English name text and recognized by that text |

---

## CR-001 - Shared picker search has no visible focus indicator

- **Severity:** Major (withdrawn)
- **Area:** Accessibility, shared controls
- **Status:** withdrawn
- **Resolved:** 2026-12-06, reviewed source at `08e35ad`
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** [resource-picker.css](../../src/shared/resource-picker.css#L136-L140) removes both the outline and box-shadow on `.rp-search input:focus` and `:focus-visible` with `!important`. The input is borderless and transparent at [resource-picker.css:597-606](../../src/shared/resource-picker.css#L597-L606). The global visible-focus rule at [foundation.css:197](../../src/core/foundation.css#L197) is therefore overridden, and no `.rp-search:focus-within` rule exists in any of the 36 stylesheets (verified by repository-wide search).

**Follow-up evidence (2026-12-06, source at `eba89c1`).** The actual [picker markup](../../src/shared/resource-picker.js#L424) uses a label with both `.app-search-field` and `.rp-search`. The existing [shared control rule](../../src/shared/controls.css#L146-L150) sets the wrapper border color on `:focus-within`. The absence of a picker-specific rule does not establish that focus is invisible. This is a plausible false positive; verify the rendered wrapper indicator and contrast in both themes before proposing any CSS change. The original evidence is retained above; the finding is resolved below as withdrawn.

**Why withdrawn.** The wrapper is the rendered focus target: the picker markup at [resource-picker.js:424](../../src/shared/resource-picker.js#L424) puts `.app-search-field` and `.rp-search` on one label, [controls.css:146-150](../../src/shared/controls.css#L146-L150) changes that wrapper's border on `:focus-within`, and the token resolves through [foundation.css:66](../../src/core/foundation.css#L66) to the primary brand color. The original claim that no focus indicator exists is therefore not supported. Whether a one-pixel border change is sufficiently visible in both themes is a browser and design question, not a proven defect.

**Reopen condition.** Only with browser evidence that the focused picker search has no discernible change in either theme, or a measured contrast failure against the approved token. Record that as a new finding with the screenshots or measurement; do not reopen this entry without it.

**Verification performed.** Traced the markup, wrapper rule, specificity and token. The input-level rule suppresses only the input outline; the label keeps its own border, so the original evidence covered the wrong element. No browser run was performed and none is claimed.

---

## CR-002 - README repeats a superseded Git rule

- **Severity:** Minor
- **Area:** Documentation
- **Status:** verified
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)
- **Verified in:** `776c0f8`, 2026-12-03

**Evidence (baseline `ff9bb87`).** README.md stated "ChatGPT GitHub PR workflow only; local Codex must not use Git". [AGENTS.md:38-40](../../AGENTS.md#L38-L40) allows local Git inspection and fetch and states that older general no-Git guidance is superseded. The linked [git-branching-model.md:12](../git-branching-model.md#L12) also defers local permissions to AGENTS.md.

**Impact.** A reader following the README will believe read-only history inspection is forbidden, and product-specific naming ("Codex", "ChatGPT") no longer matches the workflow-based agent roles. The rule also sits in the document that does not own it.

**Verification.** [README.md:101](../../README.md#L101) now reads "connected PR conventions; agent permissions are defined in AGENTS.md", and the superseded clause is gone. Confirmed by reading the current file; no further action.

**Fix guidance.** Replace the clause with a pointer to the owning policy, for example: "Git branching and commit style for connected GitHub PR agents; local workspace agent Git permissions are defined in AGENTS.md." Keep the links.

**Acceptance checks.** `README.md` no longer contains "must not use Git"; the sentence points to AGENTS.md; no other doc repeats the superseded rule.

**Do not.** Restate the full permission matrix in the README.

---

## CR-003 - OpenSpec context claims there is no build step

- **Severity:** Minor
- **Area:** Documentation, OpenSpec
- **Status:** verified
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)
- **Verified in:** `776c0f8`, 2026-12-03

**Evidence (baseline `ff9bb87`).** openspec/config.yaml described "no build step or backend". The repository runs `npm run build` through Rollup and publishes `bin/` ([README.md:15-34](../../README.md#L15-L34), [source-map.md:5](../source-map.md#L5), [AGENTS.md](../../AGENTS.md) section 1). The config was last committed on 2026-11-22, before the browser-library bundling change.

**Impact.** Agents that load the OpenSpec context are told the wrong artifact model, which can produce proposals that ignore the build, `file://` and vendor constraints.

**Verification.** [openspec/config.yaml:4](../../openspec/config.yaml#L4) now states that `npm ci` installs dependencies, `npm run build` (Rollup) generates `bin/`, and `src/` is not a runnable artifact. Consistent with README and the source map.

**Fix guidance.** Correct the sentence to describe the current model: static browser prototype in `src/`, bundled by Rollup into a self-contained `bin/` artifact, in-memory project data, English/Russian localization, no backend. Keep it to one line; do not copy the README.

**Acceptance checks.** `openspec/config.yaml` contains no "no build step" claim; its description agrees with README, AGENTS.md and the source map.

---

## CR-004 - Three links target renamed design-guide anchors

- **Severity:** Minor
- **Area:** Documentation links
- **Status:** verified
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)
- **Verified in:** `776c0f8`, 2026-12-03

**Evidence (baseline `ff9bb87`).** README targeted `#liberty-derived-dark-map-style-issue-177-supersedes-163`, [README.md:110](../../README.md#L110) targeted `#places-maps-and-browser-geocoding-issue-158`, and [browser-geocoder-setup.md:70](../browser-geocoder-setup.md#L70) targeted the same missing anchor. The headings were "Places map and browser geocoding" and "Basemap ownership and maintenance" ([design-document.md:204](../design-document.md#L204), [:210](../design-document.md#L210)).

**Impact.** Readers landed at the top of the design guide instead of the rationale they were promised; the same defect appeared in three places.

**Verification.** [README.md:105](../../README.md#L105) and [README.md:111](../../README.md#L111) now target the current headings, and [browser-geocoder-setup.md:70](../browser-geocoder-setup.md#L70) matches. A repository-wide link and fragment scan of maintained docs reports zero unresolved links.

**Fix guidance.** Retarget the links to `design-document.md#places-map-and-browser-geocoding` and `design-document.md#basemap-ownership-and-maintenance`. Do not rename headings to preserve old anchors.

**Acceptance checks.** All repository-local Markdown links and fragments resolve; a search for `issue-158` and `issue-177` in maintained docs returns no link targets.

---

## CR-005 - Settlement filtering described as "being verified" after #349 closed

- **Severity:** Minor
- **Area:** Documentation status
- **Status:** verified
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)
- **Verified in:** `776c0f8`, 2026-12-03

**Evidence (baseline `ff9bb87`).** design-document.md said "Settlement-only filtering is being verified under issue #349". The change is archived as accepted on 2026-11-26 and its behavior is recorded in [places spec:143-198](../../openspec/specs/places/spec.md#L143). The document's review stamp read 2026-11-22 although the file was edited on 2026-12-02.

**Impact.** Readers could not tell implemented behavior from in-flight verification, which is the distinction the documentation architecture requires. A stale review date weakened trust in the whole guide.

**Verification.** The "being verified" sentence is gone, and [design-document.md:3](../design-document.md#L3) now carries a neutral status line instead of a stale review date. The Places capability remains the linked owner of the behavior.

**Fix guidance.** State that settlement filtering is implemented and that its verified requirements live in the Places capability, keeping any genuine hosted-QA caveat. Update or remove the review-date stamp so it does not predate later edits.

**Acceptance checks.** The sentence no longer says "being verified"; the link points at the current Places requirement; the review stamp is consistent with the last substantive edit.

---

## CR-006 - GEDCOM import requirement has no scenario

- **Severity:** Major
- **Area:** OpenSpec contract
- **Status:** verified
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)
- **Verified in:** `776c0f8`, 2026-12-03

**Evidence (baseline `ff9bb87`).** [gedcom-import spec:62](../../openspec/specs/gedcom-import/spec.md#L62), "Preserve married surname extensions across exporters", had no `#### Scenario` block. The spec validator reported `requirements.5.scenarios: Requirement must have at least one scenario` and exited non-zero.

**Impact.** A requirement that changes imported canonical names had no testable description, so a fixing agent could not tell an implementation regression from an intended variant. It was the only blocking error in the strict spec suite.

**Verification.** The requirement now sits at [gedcom-import spec:76](../../openspec/specs/gedcom-import/spec.md#L76) with scenarios, and `openspec validate --strict --specs` passes all 20 specs.

**Fix guidance.** Add scenarios that describe observable outcomes, not implementation: an unambiguous distinct `_MARNM` maps the married surname to `names.last`, preserves the original surname as `names.maiden` when no explicit maiden exists, and retains the previous full name in `profile.alternativeNames`; an explicit maiden name is preserved instead of overwritten; multiple distinct `_MARNM` values are reported without choosing one arbitrarily.

**Acceptance checks.** `openspec validate gedcom-import --type spec --strict` exits 0; the new scenarios use WHEN/THEN and avoid naming helper functions or internal fields beyond the contract.

**Do not.** Weaken the requirement text or delete the requirement to pass validation.

---

## CR-007 - Strict validation policy is undecided

- **Severity:** Minor
- **Area:** OpenSpec hygiene
- **Status:** verified
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)
- **Verified in:** `776c0f8`, 2026-12-03

**Evidence (baseline `ff9bb87`).** `openspec validate --strict --specs` (CLI 2.0.0) reported 20 items: 3 passed, 17 failed. Sixteen failures were the `Requirement text is very long (>500 characters)` warning treated as a failure by `--strict`; one was CR-006's error. The OpenSpec README asks for honest reporting and warns against mechanically rewriting requirements to silence warnings ([openspec/README.md:19-26](../../openspec/README.md#L19-L26)).

**Impact.** The documented validation command never passed, so agents could not use it as a signal and might either ignore it or split requirements cosmetically.

**Verification.** The requirement structure was reconciled in `776c0f8`; `openspec validate --strict --specs` now reports 20 passed, 0 failed, and `--changes` reports no active items. The policy question is resolved by the passing suite rather than by an explicit acceptance rule.

**Fix guidance.** Record a policy decision: either accept long-requirement warnings explicitly for the affected capabilities and stop treating strict mode as a gate, or split the requirements into one behavior each. This is a founder decision; do not rewrite text solely to silence the warning.

**Acceptance checks.** The decision is recorded where validation is described; the reported validation state matches reality.

---

## CR-008 - `!important` declarations invert cascade ownership

- **Severity:** Minor
- **Area:** CSS architecture
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Source now has 77 `!important` declarations (99 when recorded). `foundation.css` has 36: 32 in the accepted mobile/tablet drawer blocks and 4 guards, matching the lines described in code style; `resource-picker.css` and `controls.css` have none; the `module-filters.css` and `relationship-forms.css` exception lines in code style match the source. Founder visual QA passed in both themes (#698).
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** There are 99 `!important` declarations across 16 stylesheets (95 when this finding was recorded). 41 sit in [foundation.css](../../src/core/foundation.css#L3713), largely responsive overrides of module layout (`body.mobile-details-open ... { display:none!important }` at [:3713](../../src/core/foundation.css#L3713), the mobile choice sheet at [:3725-3738](../../src/core/foundation.css#L3725-L3738), and sidebar visibility at [:3812](../../src/core/foundation.css#L3812) and [:3837](../../src/core/foundation.css#L3837)). 13 more are in [resource-picker.css](../../src/shared/resource-picker.css#L34), and the rest are spread across module stylesheets.

**Impact.** `foundation.css` loads before feature styles, so it must use `!important` to win. That makes later feature rules unpredictable and pushes future authors toward more overrides, contrary to the ownership rule in [AGENTS.md](../../AGENTS.md) section 5. The mobile states are legitimate; the mechanism is the problem.

**Fix guidance.** Document the responsive exception at the foundation owner, and replace feature-level `!important` with properly scoped selectors in the owning stylesheet where it is safe. Treat the foundation responsive block as an accepted exception unless a lower-risk alternative is designed and verified. Do not run a blanket removal.

**Acceptance checks.** The exception is documented where CSS ownership is described; the count of non-exception `!important` declarations decreases or stays justified; founder browser QA confirms mobile sheets, drawers and inspectors are unchanged.

**Fix evidence (2026-12-07, [Stage 2 review](reviews/2026-12-07-stage2-shared-mechanisms.md)).** Removed all 13 `!important` declarations from [resource-picker.css](../../src/shared/resource-picker.css) (replacing them with scoped selectors, `--rp-filter-*` custom properties updated from [resource-picker.js](../../src/shared/resource-picker.js), preview-stage CSS sizing instead of inline style in [resource-picker-media.js](../../src/shared/resource-picker-media.js), and grouped desktop `[hidden]` cascade rules) and removed the redundant `!important` rule from [controls.css](../../src/shared/controls.css) covered by `foundation.css`. Documented the accepted `foundation.css` (`@media (max-width: 900px)`), `module-filters.css` (lines 580-581, 728-730, 892), and `relationship-forms.css` (lines 1190-1192, 2616, 3197) exceptions in [code-style.md](../code-style.md#css-and-localization). Visual/mobile browser QA remains founder-pending.

**Fix evidence (2026-12-09, #698).** Reduced [foundation.css](../../src/core/foundation.css) `!important` declarations from 41 to 36:
- 32 are the accepted mobile and tablet drawer blocks.
- 4 are justified guards, now documented in [code-style.md](../code-style.md#css-and-localization).

The changes:
- The `.mobile-*-trigger[hidden]` rule no longer needs `!important`: the tablet trigger rules now carry `:not([hidden])`, and its duplicate inside the mobile block is removed.
- The mobile-open inspector toggle rule no longer needs `!important`: a cascade audit found no competing rule.
- The unused `.choice-status` rule held 3 declarations.

A consumer scan found 21 unused selector groups, which were removed:
- Global search
- Startup import tile
- Profile popover status
- Rotate-up/right/down icons
- Exact-only date field
- Two-column project settings form
- And others

Notes collection form rules moved to [browser-editor.css](../../src/modules/notes/browser-editor.css).

Computed styles were compared for every element in 36 scenes per theme, in light and dark, at 1440, 1024 and 390 px. The scenes cover startup, topbar popovers, settings, overview, all seven modules with their sections and details drawers, the board, the profile, GEDCOM import and the Notes collection dialog. They matched, except for tree portrait hydration timing in the first light-theme Family Tree scene at desktop and tablet width. Founder visual QA passed in both themes on 2026-12-09 (#698). Reviewer verification is still pending.

---

**Follow-up (2026-12-09, #706).** Module and shared stylesheets went from 43 to 36 `!important` declarations. The `.people-columns-option input` reset restated defaults and was removed. The `.people-select-column` and Archive favourite/actions column alignment now use table-scoped selectors. The Archive sidebar folder tree padding had no competing rule. The remaining 36 are grouped by reason in [code-style.md](../code-style.md#css-and-localization). The same change removed 458 selectors that only matched classes no script, page, catalog or vendor bundle produces, and moved the Notes responsive and Add Events rules from `places/main.css` and `albums/tagging-dialogs.css` to Notes stylesheets. Computed styles of every element in 39 scenes, light and dark, at 1440, 1024 and 390 px showed no differences beyond focus, transition, image-load and toolbar-overflow timing. Founder visual QA passed on 9 December 2026. Status unchanged.

## CR-009 - No check protects the shared-global load contract

- **Severity:** Minor
- **Area:** Standards enforcement
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The check is listed in `tests/README.md`, runs in `npm test`, and asserts that a synthetic duplicate top-level `const` throws `SyntaxError`. No build or CI file changed.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** A scan of the 149 application scripts in `src/index.html` found 3,908 top-level bindings and zero collisions, so the contract currently holds. Nothing enforces it: [package.json:9-14](../../package.json#L9-L14) has no lint script, no linter dependency, and the `test` script intentionally fails. The `.markdownlint*.yaml` files exist without an installed linter. A duplicate `const` or `let` in two concatenated scripts is a load-time `SyntaxError` that blanks the application.

**Impact.** The architecture's most fragile invariant depends on author discipline alone, and a failure appears only at runtime. Mixed formatting and drifting conventions have the same unprotected status.

**Fix guidance.** Prefer a small maintained check under `tests/shared/` that parses `src/index.html`, collects top-level declarations, and fails on a duplicate binding; it runs without changing the build pipeline and needs no new dependency. Formatting enforcement and a Markdown link check are optional follow-ups. Any change to `rollup.config.js` or CI is a protected operation and needs separate founder approval.

**Acceptance checks.** The check fails on a synthetic duplicate added temporarily and passes on the current tree; the suite is listed in the tests documentation; no build or workflow file changes without approval.

**Fix evidence (2026-12-07, [Stage 2 review](reviews/2026-12-07-stage2-shared-mechanisms.md)).** Added dependency-free [test-global-load-contract.cjs](../../tests/shared/test-global-load-contract.cjs) (registered in [tests/README.md](../../tests/README.md)) that parses `src/index.html`, checks unique/existing CSS & script entries, compiles all 147 non-standalone classic scripts together via `vm.Script`, and asserts a synthetic duplicate top-level `const` binding throws `SyntaxError`. Zero build or CI changes made.

---

## CR-010 - Raw HTML sinks rely on convention-only escaping

- **Severity:** Minor
- **Area:** Security, maintainability
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Policy is in code style (DOM and imported content). The #693 review covered every module; its one confirmed path is closed by CR-058. Reviewer sample of the board-file boundary: all five identifier collections are pattern-checked, cross-references resolve to those validated sets, and project place references resolve through `getPlace` or fall back to a board place.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** Source contains 223 `.innerHTML` assignments (222 when recorded), one shared `escapeHtml` helper at [shared-actions.js:2998](../../src/shared/shared-actions.js#L2998), and exactly one sanitizer, `sanitizeImportedDocumentHtml` at [archive-documents.js:34-40](../../src/modules/archive/archive-documents.js#L34-L40), which wraps `DOMPurify.sanitize` for imported DOCX. Sampled sinks escape record fields correctly, and the GEDCOM and DOCX import paths pass text through the shared helper or the sanitizer. There is no static check or lint rule against adding an unescaped interpolation of imported or user-edited text.

**Impact.** Imported names, notes and descriptions are untrusted input. One missed escape in a future template becomes stored script execution in a prototype that handles real research files, and reviewers have no cheap way to notice. The single sanitizer is correct but is a narrow boundary for a large HTML surface.

**Fix guidance.** State the escaping policy where rendering conventions belong: interpolated record or label text passes `escapeHtml` or a translated-text helper; new code prefers `textContent`/`createElement`; raw HTML is limited to reviewed builders. Optionally maintain a short allowlist of sanctioned raw sinks. Do not mass-rewrite existing templates.

**Acceptance checks.** The policy is documented; a sample audit of the changed area finds no unescaped record fields; any new raw sink in the change is justified in review.

**Fix evidence (2026-12-07, [Stage 2 review](reviews/2026-12-07-stage2-shared-mechanisms.md)).** Documented the DOM escaping policy, `i18nT` HTML-escaping rule (`escapeValue: false`), and allowlisted pre-sanitized HTML pipelines (DOMPurify DOCX, Quill delta, static icons, validated `http:`/`https:` URLs) in [code-style.md](../code-style.md#dom-and-imported-content). Audited `.innerHTML` templates across `src/shared/` and `src/core/` (`app-shell.js`, `state-tree-core.js`, `resource-picker*.js`, `entity-link-pickers.js`, `upload-staging.js`, `date-and-place-fields.js`, `genealogy-date-editor.js`, `person-name-helpers.js`, `filter-fields.js`, `filter-interactions.js`, `inspector-sort.js`, `shared-actions.js`), fixed unescaped interpolations in resource pickers and [shared-actions.js:1781](../../src/shared/shared-actions.js#L1781), and verified imported DOCX sanitization via `tests/archive/test-docx-sanitization.cjs`.

**Risk review (2026-12-09, [#693 review](reviews/2026-12-09-html-escaping.md)).** Source-to-sink review across all modules with browser payload probes. Probed: every authored field of the sample project, GEDCOM import fields, geocoder results, rich text, DOCX and every `.ggboard` field. One unescaped path was confirmed and fixed (CR-058, imported board identifiers). The code style now covers identifiers and enum values from untrusted input. Independent re-review pending.

---

## CR-011 - Bare `console.error` without context

- **Severity:** Nit
- **Area:** Diagnostics
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The call at `geneograph-person-dialog.js:532` carries a module prefix; no bare `console.error` call remains in `src/`.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** `geneograph-pickers.js:3169` (file since split) calls `console.error(error)`. The other 25 console calls in `src/` carry a module-prefixed message.

**Impact.** A diagnostic without a module prefix is hard to attribute when several features log during one session. No behavioral effect.

**Fix guidance.** Add a short prefixed message, matching the surrounding convention.

**Acceptance checks.** The call includes a module-context string; no new bare console calls appear in the change.

**Fix evidence (2026-12-07).** Added a module-prefixed board person transaction diagnostic, retaining the original error argument, rollback and user toast. Nine assertions using the production transaction function passed in a disposable V8 probe; native Geneograph checks remain pending. Localization N/A for the changed diagnostic; the existing user-facing toast remains unchanged.

---

## CR-012 - Link targets renamed GEDCOM requirement

- **Severity:** Minor
- **Area:** Documentation links
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The fragment resolves to the heading at `gedcom-import/spec.md:122`; the old fragment is gone. A scan of 348 relative links in maintained Markdown (archives and dated reports excluded) found no unresolved fragment.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** 2026-12-06 verification pass

**Evidence.** [project-data-contract.md:18](../project-data-contract.md#L18) links to `#requirement-preserve-additional-family-events-and-date-qualifiers`. The requirement heading at [gedcom-import spec:104](../../openspec/specs/gedcom-import/spec.md#L104) now reads "Preserve additional family events, burial facts, and date qualifiers", so the fragment no longer resolves. A repository scan finds this single reference.

**Impact.** The citation silently lands at the top of the specification instead of the supporting requirement, in the document that owns event and date semantics.

**Fix guidance.** Retarget the fragment to `#requirement-preserve-additional-family-events-burial-facts-and-date-qualifiers`. When a requirement heading changes, update inbound fragments in the same change. Consider a stable requirement identifier if renames become frequent.

**Acceptance checks.** The maintained-document link scan reports zero unresolved fragments; no reference to the old fragment remains.

**Do not.** Rename the requirement heading back solely to preserve the old anchor.

**Fix evidence (2026-12-07).** Retargeted the project data contract citation to the current requirement slug, verified against the actual heading at the accepted base `99a17e4`. Kept the historical old-fragment evidence in this register. Targeted anchor check passed; no repository-wide link scan claimed. Localization N/A.

---

## CR-013 - Import mapper is a 1,393-line monolith

- **Severity:** Major
- **Area:** Architecture, maintainability
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). `mapGedcomImportWithDiagnosticsBody` is 13 lines; stages are 90 to 302 lines (`createGedcomMapContext`, 253 lines, is the shared context, not a stage). A whitespace-normalized line comparison of `5115fc1` shows that every removed line outside the dialog binder reappears unchanged, which supports "moved without edits". The GEDCOM, matching-status and multilingual checks pass.
- **Fixing agent:** local workspace agent, 2026-12-09 ([#695](https://github.com/geneograph-team/geneograph-prototype/issues/695))
- **Found in:** [2026-12-06 GEDCOM import review](reviews/2026-12-06-gedcom-import.md)

**Evidence.** `mapGedcomImportWithDiagnosticsBody` spans lines 1,706-3,098 of the former `gedcom-import.js` of a 5,014-line file: 1,393 lines, about twenty pieces of mutable state at lines 1,716-1,738, and nested closures for rich text, notes, citations, web links, photos and places. It maps people, names, families, events, citations, sources, notes, media, places, containers and the final report in one pass.

**Impact.** Every stage change re-enters the whole function, merge conflicts concentrate in one place, and stage-level unit tests are impossible without the full fixture. The maintained check is a 157 KB end-to-end script, which protects behavior but cannot isolate a failing stage. Reviewing a change here means reading a 1,393-line body, which is how defects survive review.

**Fix guidance.** Extract stages behind one explicit context object: person/name mapping; family and event mapping; evidence, citations and sources; notes and rich text; media and photos; places and coordinates; containers, provenance and the final report. Keep the mapper as an orchestrator that owns the context and the report. Preserve the cooperative `checkDeadline` calls and the `used`-node accounting. Extract in-file first so no global or load-order change is needed; split into new script files only with `src/index.html` ordering proof and the full module check.

**Acceptance checks.** Orchestrator under 250 lines and each extracted stage under 400; `node --check`; `check-gedcom-import.cjs`, `test-gedcom-multilingual-matching.cjs` and (after CR-016) `test-gedcom-matching-status.cjs` pass; fixture output is unchanged for records, warnings, IDs and report fields; no new top-level bindings.

**Do not.** Change mapping semantics, warning text, emitted IDs, import limits or attachment behavior as part of the extraction. Do not split by arbitrary line count or introduce a framework.

**Fix evidence (2026-12-09).** The old `gedcom-import.js` is now nine files in `src/index.html` order, so the line references above are historical. `mapGedcomImportWithDiagnosticsBody` in `gedcom-map.js` is a 13-line orchestrator. It calls `createGedcomMapContext` (253 lines: the state, caches and node readers) and then six stages in the former order: records (211 lines), family links (270), evidence (302), attachments (205), unused nodes (90) and finish (125). Stage bodies moved without edits. Each stage reads its inputs from the context and publishes values that later stages need, such as `linkSource` and the attachment report. The deadline checks and the `used` node accounting are unchanged. The only new top-level bindings are the stage functions; there is no new shared state, and the global load contract passes. Verification:

- A disposable recorder serialized 483 parse, map, report and outcome results from `check-gedcom-import.cjs`, plus the full stress fixture draft. The output is byte-identical before and after.
- The GEDCOM, matching-status, multilingual matching, activity, insights and stress fixture tests pass, and so does the full suite.
- The tests' load lists now come from `tests/projects/gedcom-files.cjs`.

---

## CR-014 - Mapping deadline reuses the parse budget and message

- **Severity:** Minor
- **Area:** Diagnostics, correctness of feedback
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Mapping has its own `mappingMilliseconds` budget and `projects:gedcom.errors.mappingTimeout` message; `check-gedcom-import.cjs` asserts both the parse and the mapping timeout.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** [2026-12-06 GEDCOM import review](reviews/2026-12-06-gedcom-import.md)

**Evidence.** The mapping deadline at lines 1,711-1,715 of the former `gedcom-import.js` compares elapsed time with `GEDCOM_IMPORT_LIMITS.parseMilliseconds` (5,000 ms, line 7) and throws "The GEDCOM file took too long to parse." The same message is used by the parser at line 84. Mapping is a separate phase with its own start time.

**Impact.** A slow mapping phase is reported as a parse failure, which misdirects diagnosis and makes the two budgets impossible to tune separately. Large imports on slow devices can abort with a message that names the wrong phase.

**Fix guidance.** Give mapping its own budget (or a phase-aware message) and include the phase in diagnostics. Keep the parse limit and message unchanged. Do not simply raise the limit.

**Acceptance checks.** A synthetic test with a very low mapping budget reports a mapping phase timeout, not a parse timeout; the existing parse-timeout check still passes.

**Fix evidence (2026-12-07).** Kept parsing and mapping budgets at 5,000 ms each, made their timeout errors distinct and localized the two messages through semantic `projects` catalog keys. Attachment-preview rebuild failures now reach the actual import error panel rather than being presented as attachment-read/download failures; staged results remain available for retry. Added deterministic-clock coverage in the existing GEDCOM check and EN/RU assertions in the foundation check. Disposable production-source probe passed 24 assertions, including both deadline paths and localized display with catalog-backed doubles. Native checks and browser QA remain pending. Localization partial: touched timeout messages migrated, remaining GEDCOM UI stays legacy for its owner review.

---

## CR-015 - Import dialog binder is 441 lines

- **Severity:** Minor
- **Area:** Maintainability, UI
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Largest unit is 73 lines. The dialog markup is identical to the pre-split template apart from `return`, and the `gedcomText` key set is identical. Behavior rests on the fixer's A/B browser run and founder GEDCOM QA in EN/RU (#689).
- **Fixing agent:** local workspace agent, 2026-12-09 ([#695](https://github.com/geneograph-team/geneograph-prototype/issues/695))
- **Found in:** [2026-12-06 GEDCOM import review](reviews/2026-12-06-gedcom-import.md)

**Evidence.** `openImportModal` at line 4,558 of the former `gedcom-import.js` is 441 lines and mixes file selection, staging, progress, report rendering, matching-status binding and the download action, with nested `readFile` and `syncDownloadButton` helpers.

**Impact.** The dialog is the main import surface and changes often; one 441-line binder makes each UI change a whole-function review and encourages duplicated progress wiring.

**Fix guidance.** Split into file selection/staging, progress, report rendering, matching-status binding and download action. Reuse the shared upload-staging and status helpers where ownership matches.

**Acceptance checks.** Each unit is under 120 lines; dialog flow, strings and matching-status behavior are unchanged; EN/RU strings stay identical.

**Do not.** Change the import flow or copy as part of the split.

**Fix evidence (2026-12-09).** `gedcom-import-dialog.js` splits the binder into markup, one dialog state object (elements, staged inputs and revision) and handler units. Those units cover file reading, folder staging and removal, preview refresh, download start, stop and progress coalescing, and submission. The largest unit is 73 lines and `openImportModal` is 20. The strings and markup are unchanged, and download progress still uses the shared `createUploadProgress`.

A browser A/B check ran the old and new binders through the same scenario, with the downloader stubbed. The scenario covered:

- Loading a MyHeritage file with one local and five online photos.
- Download start, stop, resume and finish.
- Folder staging and removal.
- An invalid file.

All eight recorded states were identical: button text and state, disabled controls, progress, attachment status, warnings and preview. A new import with a matched folder photo committed and opened the result view.

---

## CR-016 - Matching-status check fails to load after helper extraction

- **Severity:** Minor
- **Area:** Test integrity
- **Status:** verified
- **Verified:** 2026-12-07, `ab6014b`; native `node tests/projects/test-gedcom-matching-status.cjs` passes.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** [2026-12-06 GEDCOM import review](reviews/2026-12-06-gedcom-import.md)

**Evidence.** [test-gedcom-matching-status.cjs:8](../../tests/projects/test-gedcom-matching-status.cjs#L8) slices source from `function showGedcomImportResult(`, which begins at source line 4,998, and runs it in a bare VM context. That function calls `gedcomImportCleanNotice`, defined earlier at line 4,503, so the check exits 1 with `ReferenceError: gedcomImportCleanNotice is not defined`. The command failed during this review.

**Impact.** A maintained check for matching-status reporting silently stopped exercising its behavior, and nothing runs the suite automatically. The module's coverage claim is weaker than the file count suggests.

**Fix guidance.** Load the helper into the VM context, or evaluate the whole module with the existing stubs. Prefer a harness that does not depend on a source slice boundary, since that boundary moves whenever a function is extracted.

**Acceptance checks.** The check exits 0; a deliberate regression in the status/notice selection makes it fail; no assertion is deleted or weakened.

**Do not.** Fix the failure by removing the failing call or the assertion.

**Fix evidence (2026-12-07).** Replaced source-slice harness with full production GEDCOM module evaluation, using only external UI/place-normalization doubles and a fake job controller. Retained all existing assertions; added clean notice, lookup warning and missing attachment cases. No runtime source changes. At base `1375824`, disposable V8 Node-API shim reproduced original failure after 15 assertions, repaired test passed 70 assertions; deliberately forcing clean notice and omitting cancellation each failed. Native Node suite, build and catalog verification remain pending (sandbox cannot resolve GitHub or access working checkout); shim results are not native Node test passes. Localization N/A: test harness only. Independent reviewer to verify after native run.

---

## CR-017 - Duplicate localization preference ownership

- **Severity:** Minor
- **Area:** Localization, startup state
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). `src/localization/i18n.js` alone reads and writes the preference, under the single key `geneograph.language`; the foundation test passes.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 quick-win review, `99a17e4`

**Evidence.** The adapter resolved startup language from `geneograph-language` and normalized URL input independently of the application's `initialLanguage()`, which used `geneograph.language`. A conflicting saved preference or invalid URL could initialize different languages before the legacy state synchronized the adapter.

**Fix evidence.** Removed the duplicate adapter preference resolver. The canonical startup owner resolves URL/storage, consumes a valid handoff and synchronizes i18next; `setLanguage()` persists the established key. Retained existing valid/invalid URL semantics and left the obsolete key untouched. Six startup/switch scenarios passed 48 production-source assertions with storage/history and i18next doubles. Expanded the maintained foundation test to cover the same boundary. Actual i18next integration/build/browser verification pending.

**Acceptance checks.** Foundation test and localization catalog pass; switch EN/RU and reload with conflicting saved preferences, valid and invalid URL handoffs; confirm state, rendered language and persistence agree. Localization foundation change, not a feature migration.

**Close-out (2026-12-08, #691).** Language startup, `applyLanguage`, `setLanguage` and `LANGUAGE_STORAGE_KEY` moved into `src/localization/i18n.js` when the legacy engine was retired (#680), so one file owns the preference. Status unchanged until independent re-review.

---

## CR-018 - Stale review and localization documentation

- **Severity:** Minor
- **Area:** Documentation
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Code style and the roadmap describe the implemented i18next foundation and the retired legacy engine.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 quick-win review, `99a17e4`

**Evidence.** The roadmap still said preparation was pending after founder acceptance; code style still described i18next as a future foundation.

**Fix evidence.** Reconciled roadmap, next actions and code style with accepted Stage 0, the implemented pilot, per-owner localization migration and separate Fink workflow verification. Preserved historical review scores and remaining scope. Localization N/A.

**Acceptance checks.** Review documentation against #309 and current runtime; no broader acceptance implied.

---

## CR-019 - Redundant GEDCOM attachment state updates

- **Severity:** Nit
- **Area:** GEDCOM import dialog
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The successful read branch of `readGedcomImportFile` sets help visibility and clears the status once.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 quick-win review, `99a17e4`

**Evidence.** After a successful file read, the local-attachment branch repeated an already established visibility assignment and cleared an already empty attachment-status container.

**Fix evidence.** Removed the redundant operations; retained the existing attachment help text, section visibility and initial status clearing. Included in the CR-014 change. Syntax check passed; native/browser verification pending. No new UI strings.

**Acceptance checks.** Verify GEDCOM files with local references, online references, both and neither; attachment section visibility/help and preview behavior remain correct.

---

## CR-020 - Retired Tree canvas status styles

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Tree quick-win review, `dca00b3`

**Evidence and fix.** The three `.tree-canvas-status` rules had no current markup producer or other source reference in the repository search. The active status is `.tree-layout-status`, created and updated in `tree-view.js`. Removed only the obsolete rules. Active layout feedback, connector styles and palette rules unchanged.

**Acceptance.** Browser QA: pending layout, warning disclosure and retry, EN/RU and both themes; no appearance change expected. Localization N/A.

---

## CR-021 - Unreachable Tree render fallback paths

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698). No optional-call or `||` fallback around `renderFamilyTreePreserveScroll` remains.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Tree quick-win review, `dca00b3`

**Evidence and fix.** The shared scroll-preserving renderer is defined before both People editors in the classic shell and always returned true. Four optional-call/OR fallback expressions could never reach the second render in normal operation. Replaced with direct calls; removed the now-unused constant return. Retained existing capture, centering priority and restoration behavior. Production-source before/after probes agreed for existing canvas, pending center and absent canvas.

**Acceptance.** Verify Tree person save, possible-match navigation/connection and relationship refresh preserve scroll or intentional centering and render once. No user-facing strings changed.

---

## CR-022 - Unused currentTreePeople wrapper

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Tree quick-win review, `dca00b3`

**Evidence and fix.** Repository search returned the declaration and four test source-slice markers, with no runtime call. Removed the wrapper and moved all four source-slice starts to the immediately following `currentTreeFamilies` declaration. The rest of the loaded source region is byte-identical; no assertions removed. Retained Publish's family helper and the shared Tree data helper used by stress-fixture checks.

**Acceptance.** Run the maintained collateral, branches, occurrences, parental-family-selection and stress-fixture checks. Collateral assertion body passed 2888 assertions in a disposable V8/fs/VM shim, not a native Node run. Localization N/A.

---

## CR-023 - Unused Tree diagnostics alias

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Tree quick-win review, `dca00b3`

**Evidence and fix.** No use of `treePerf.valid` in the Tree consumers or diagnostics tests. Removed only the alias; the actual `appPerf.valid` owner and recorder behavior remain. Existing Tree diagnostics assertion body passed 37 assertions in a disposable shared-scope V8 execution.

**Acceptance.** Run native Tree performance and application diagnostics checks. No new performance claims or timing thresholds. Localization N/A.

---

## CR-024 - Unreferenced Archive wrappers and formatters

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698). `localizedSourceCategoryShortLabel` was re-added in `25b565f` with a live consumer (`resource-picker-records.js`); that is intended, not a regression.
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Archive/Albums quick-win review, PR #654 at `9064cc8`

**Evidence and fix.** Repository symbol searches returned no caller or test-loading reference for `archiveDateValue`, `archiveNoteIdsForSource`, `openArchiveCreateSourceModal`, `openArchiveAssignSourceModal`, `openArchiveLinkPersonModal`, `archiveFilesViewSubtitle`, `archiveFileFilterCount`, `connectedFilesSelectionLabel`, `connectedFilesActionLabel`, `localizedSourceCategoryShortLabel` and `connectedSourceMeta`. `sourceCategoryShortLabel` was used only by the removed localization wrapper. Removed these twelve declarations across six Archive scripts; retained active category records/labels, shared picker consumers and canonical link operations. Larger retired modal/mobile candidates deferred for lifecycle/selector review. No replacement mechanism or UI strings added; no bulk legacy catalog retirement.

**Verification and acceptance.** Six changed scripts passed V8 syntax compilation. Existing test-archive-presentation.cjs, test-archive-keyboard.cjs, test-albums-keyboard.cjs assertion bodies passed 113 assertions in a disposable V8/fs/VM shim. Run native Archive presentation/keyboard/thumbnails, project data contract, source/file linking and relevant shared picker/Albums checks; confirm source and person link actions, file/folder navigation, favorites, filters and active labels remain unchanged. Localization N/A for removal only; active Archive UI migration remains in its owner scope.

---

## CR-025 - Retired Albums stylesheet selectors

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Archive/Albums quick-win review, PR #654 at `9064cc8`

**Evidence and fix.** Repository searches found only CSS references for `albums-sort-field`, `albums-album-main`, `albums-album-more`, `albums-list-favourite-spacer`, `albums-detail-edit-actions`, `archive-inspector-edit-actions` and `albums-detail-title-field`. The current library uses the shared Sort control; live favorite/action icons and keyboard focus selectors remain in the grouped declarations. Removed only retired complete rules or selector arms, including the responsive sort width.

**Acceptance.** Inspect Albums desktop/mobile grids and list, Sort, keyboard focus, favorite and overflow actions, inspector edits; both themes, EN/RU. No visual or UI string change expected; actual browser QA pending.

---

## CR-026 - Retired Archive stylesheet selectors

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Archive/Albums quick-win review, PR #654 at `9064cc8`

**Evidence and fix.** Repository searches found only CSS references for `archive-person-filterbar`, `archive-mobile-new-folder`, `archive-file-preview-content`, `archive-file-title-field` and `archive-file-relation-icon`. Current renderers use the shared resource filter bar, location row, preview image and file-form grid. Retained all other arms in shared declarations and active mobile actions. Removed obsolete rules and selector arms only; did not change responsive breakpoint, active controls or data.

**Acceptance.** Inspect Archive desktop/mobile details/icons/images views, linked-person filter, file/folder controls, preview, title edits, relation rows and focus indicators. Both themes, EN/RU. No visual or UI string change expected. Actual browser QA pending. Across CR-025/026, removed 21 complete rules and 6 individual selector arms; structural brace and active-selector checks passed. No claim of comprehensive CSS coverage or performance improvement.

---

## CR-027 - Unreferenced Notes helpers and picker styles

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Notes/Places quick-win review, PR #654 at `834a6b7`

**Evidence and fix.** Repository symbol searches returned only the declarations of `renderRelatedNoteCollectionChips`, `getNotesLinkedById`, `getNotesForEvent`, `getNotesForSource`, `getNotesForArchiveFile`, `noteLinkedEntityCount`, `addNoteToCollection` and `removeBoardObjectsForEntity`. Removed these eight unused helpers, including the retired unscoped board mutation helper; canonical active link/deletion operations and photo/person/other live consumers unchanged. Removed the retired collection-chip selectors emitted only by the removed renderer, and the unused modal-choice/list and reciprocal-note rules. Preserved dynamically generated `notes-mobile-${state.notesMobilePane}` classes and shared/uncertain picker empty-state styles. No new UI strings or broad legacy catalog deletion.

**Verification and acceptance.** Three changed Notes scripts compiled in V8. 29 assertions passed from the maintained test-notes-review-regressions.cjs assertion body in a disposable V8 shared-scope harness (not native Node). Run native Notes review, search, editor-retention and bulk-history checks, relevant project data contract and shared picker checks; verify note creation, links/collections, selection, editing and deletion, desktop/mobile browser/editor layout and keyboard focus in EN/RU and both themes. Browser verification pending. Localization N/A for removal only; owner migration remains separate.

---

## CR-028 - Unreferenced Places helpers and stylesheet selectors

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Notes/Places quick-win review, PR #654 at `834a6b7`

**Evidence and fix.** Repository symbol searches returned only declarations of `placeReviewConnectionCount`, `placeNeedsReview`, `getPlacesNeedingReview` and `placeUpdatedLabel`. Removed these four wrappers/formatters, retaining the actual reference owner, active issue selection, matching refresh, duplicate/dismissal rules and record operations. Retired `places-sort-field` desktop/responsive rules, `places-inspector-file-list` and the unused `places-collection-link:hover` arm. Kept the live country-place hover arm and geocoder-generated attribution. No layout or canonical behavior change intended.

**Verification and acceptance.** Two changed Places scripts compiled in V8. 61 assertions passed from the maintained test-place-duplicates.cjs assertion body in a disposable V8 shared-scope harness (not native Node). Run native duplicate, unlinked, map/edit continuity, inspector and applicable geocoder/project data checks. Verify directory filters, Sort, review selection/dismissal, inspector file list, map attribution, desktop/mobile layout and both themes in EN/RU. Browser verification pending. Localization N/A for removal only. Across CR-027/028, 12 helpers, 13 rules and 1 grouped selector arm removed; structural CSS brace and active-selector checks passed. No performance claim.

---

## CR-029 - Unreferenced People helpers

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 People/Projects quick-win review, PR #654 at `bc1c644`

**Evidence and fix.** Repository search found no live caller for `peopleDateMonthIndex`, `validPeopleDate`, `calculatePeopleAge`, `peopleFilterOptions`, `collectCustomFactFields`, `personHasEducationFact`, `personHasOccupationFact`, `addChildToFamily`, `connectChildToParentFamily`, `newPersonBiologicalConflict` or `addPersonConnectionToastLabel`. Removed these eleven declarations and the month map used only by the removed date helper. The old relationship design mentions connectChildToParentFamily historically; current runtime uses the plan/apply functions directly. Retained the active calendar-aware parser, fact collection, relationship validation/plan/apply, existing toasts and shared consumers. No catalog retirement or canonical data changes.

**Verification and acceptance.** Four changed scripts passed V8 syntax compilation. Existing People columns test assertion body passed 123 assertions with production scripts in a disposable V8 shared-scope harness (not native Node). Run native People columns, directory preparation, burial/fact editor, typed mutations, family relationship and data-contract checks; confirm person add/edit, custom/repeatable facts, parent/child connection and date/age behavior unchanged. No new UI strings; broader localization remains per owner.

---

## CR-030 - Retired People stylesheet rules

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 People/Projects quick-win review, PR #654 at `bc1c644`

**Evidence and fix.** Removed four unreferenced rules for `.people-photo`, `.people-full-profile-cta`, `.profile-resource-count` and `.profile-connected-actions`. Search matches for people-photo in Albums were the distinct photo-people-photo-stage class. Kept shared mobile picker and active singular profile-connected-action selector.

**Acceptance.** Browser QA: directory, profile, Tree/People shared inspector, resource actions and keyboard focus at desktop/mobile sizes, both themes, EN/RU. No visual or UI string change intended.

---

## CR-031 - Retired Projects insights empty-state CSS

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 People/Projects quick-win review, PR #654 at `bc1c644`

**Evidence and fix.** Search found only the `.project-insights-empty` declaration in foundation.css. Active overview insights states are rendered as items, not this old empty container. Removed only that rule; active project activity empty state retained. All investigated apparently unused GEDCOM functions had actual runtime or test consumers and were retained.

**Acceptance.** Check Projects overview loading/empty/error/review states and activity in EN/RU and both themes. CSS structural checks passed for all three changed stylesheets; browser verification pending. No new localization strings or performance claims.

---

## CR-032 - Unreferenced Geneograph helpers

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Geneograph quick-win review, PR #654 at `d59fd79`

**Evidence and fix.** Repository symbol searches returned only declarations of `openSimpleModal`, `renderGeneographLayerNameField`, `addBoardToCollection`, `geneoTreeImportGroup` and `geneoReviewBoardSiblings`. Removed these five unused helpers across four scripts. Retained active collection mutation, layer editing, sidebar and review/transaction paths; other apparently unused layout and renderer helpers have real callers or test coverage and were retained. No canonical record, renderer lifecycle, new UI string or dependency changes.

**Verification and acceptance.** Four changed scripts passed V8 syntax compilation. Existing sync-match-shortlist assertion body passed 8 assertions with production code in a disposable shared-scope V8 harness (not native Node). Run native Geneograph board layout, retained selection, sidebar/paint and synchronization shortlist, optimization and transaction tests; check board collection assignment, inspector/layer naming and both directions of Tree synchronization. Localization N/A for removal only; broader migration remains in its owner scope.

---

## CR-033 - Retired Geneograph stylesheet rules

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Geneograph quick-win review, PR #654 at `d59fd79`

**Evidence and fix.** Repository searches found only stylesheet references for `geneo-sticky-content-field`, `geneo-sticky-content-input`, `geneo-person-card-field-help`, `geneo-layout-name`, `geneo-sidebar-disclosure` and its meta variants, `geneo-item-group-label`, `geneo-board-action-tile` and its icon/copy variants, and `geneo-shape-kind-value`. Removed 24 rules, including the retired tile's responsive override in Albums. Preserved active inspector grid, sidebar section/body and empty state, board empty/grid and place dialog. Dynamic node classes and export-related styles retained. No visual or behavior change intended.

**Acceptance.** Browser QA: board library cards/list and create/import actions, sidebar and layers, inspector sticky/card/shape/layout settings, keyboard focus, responsive sizes, EN/RU and both themes. CSS structural brace and active-selector checks passed; no browser verification or performance improvement claimed. No new UI strings.

---

## CR-034 - Unreferenced core and shared helpers

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Core/Shared quick-win review, PR #654 at `2142f1f`

**Evidence and fix.** Repository symbol searches returned only declarations for `samplePlaceIdFromDisplay`, `isValidGregorianDate`, `relationshipIncludesPerson`, `relationshipTypeLabel` and `relationshipHasMeaningfulEvent`. Removed these five unused wrappers. Preserved exact place lookup, calendar-aware date validation, relationship owners and event construction. Retained actual cross-module consumers and test-only helpers; no behavior, canonical data or UI string change intended.

**Verification and acceptance.** Changed scripts compiled in V8. Existing family relationship/parentage assertion body passed 131 assertions in a disposable shared-scope V8 harness (not native Node). Focused before/after date validation and relationship lookup/label probes agreed. Run native parentage, date, place, project data contract, Tree and People checks. Browser QA pending. No new localization strings.

---

## CR-035 - Unreferenced record-picker helpers

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 Core/Shared quick-win review, PR #654 at `2142f1f`

**Evidence and fix.** Repository searches found only declarations for `rpRecordFailure`, `rpRecordDecisions` and `rpRecordPreview`. Removed these three unused helpers; retained active record transactions, scoped connection change handling, record creation and picker session behavior. No UI strings or dependencies added.

**Verification and acceptance.** Changed script compiled in V8; focused record-adapter delegation parity passed with a test double. Across CR-034/035, 16 before/after date, relationship and picker probes passed. Run native record-link, picker and domain regression checks; verify create/cancel/confirm and existing membership changes. Larger shared architecture, CSS cascade and authored-content work remain in their designated review scopes. Browser QA pending.

---

## CR-036 - Unreferenced product-tour target helper

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 cumulative review, PR #654 at `b2c5e2c`

**Evidence and fix.** Repository search returned only the declaration of `geneoTourFirstVisible`. Removed the unused helper; retained active target resolution, waiting, observer and overlay lifecycle. No UI string or behavior change intended.

**Verification and acceptance.** Changed script passed V8 syntax compilation; active wait function is byte-identical. Native build and founder browser QA of tour target selection, navigation and cancellation remain pending. Localization N/A.

---

## CR-037 - Retired Publish chart connector style

- **Severity:** Nit
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The removed symbols and selectors have no remaining reference or producer (static or template-prefixed) in `src/`, `tests/`, `scripts/` or `build/`; the maintained suite passes; the affected views are covered by founder EN/RU QA (#689) and visual QA in both themes (#698).
- **Fixing agent:** connected GitHub agent, 2026-12-07
- **Found in:** Stage 1 cumulative review, PR #654 at `b2c5e2c`

**Evidence and fix.** Repository search returned only the `.publish-chart-line` declaration. Current chart markup does not emit that class. Removed only the unused rule; retained preview and card styles. Publish remains disabled; no activation, feature implementation, new strings or data changes.

**Verification and acceptance.** CSS brace/comment/string structure and active-selector checks passed. Native build remains pending; verify boundary/disabled state in browser QA. No requirement to enable Publish. Localization N/A.

---

## CR-038 - Modal capture Escape closes parent dialog before floating menus and comboboxes

- **Severity:** Major
- **Area:** Overlay interaction, accessibility
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Reading `handleModalKeydown` confirms the order: floating menu (focus returns to its anchor), then open combobox, then the modal. `test-i18n-foundation.cjs` drives the real handler through all three Escapes. The reviewer did not repeat this in a browser.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 2 controls review](reviews/2026-12-07-stage2-shared-mechanisms.md)

**Evidence.** `handleModalKeydown` at [shared-actions.js:2191-2253](../../src/shared/shared-actions.js#L2191-L2253) intercepts `Escape` in capture phase on `document` before nested picker sort menus ([resource-picker.js:211-245](../../src/shared/resource-picker.js#L211-L245)) or open shared filter comboboxes ([filter-interactions.js:1025-1144](../../src/shared/filter-interactions.js#L1025-L1144)) dismiss, closing the parent modal on the first keypress.

**Fix evidence (2026-12-07).** Updated `handleModalKeydown` to dismiss any active floating menu (`#projectMenu`, `#relativePopover`, `.menu-popover`, `.manage-relative-menu`, `[data-place-duplicate-menu]`) and restore `menuLifecycleAnchor` focus before `closeModal()`, and yield first `Escape` to any open `.shared-filter-combobox.is-open` inside `modalBackdrop` (with `combobox` bubble handler at `filter-interactions.js` restoring focus to `input`). Second `Escape` closes the modal. Verified with real `handleModalKeydown`/`closeMenu`/`closeModal` assertions in [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs). Browser QA pending.

---

## CR-039 - Shared filter options translate authored record and surname labels

- **Severity:** Major
- **Area:** Localization boundary
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Option labels resolve only through record provenance; no value translator remains in `src/`.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 2 controls review](reviews/2026-12-07-stage2-shared-mechanisms.md)

**Evidence.** `sharedFilterOptionLabel` ([filter-fields.js:439-455](../../src/shared/filter-fields.js#L439-L455)) and listbox rendering/search ([filter-interactions.js:709, 793](../../src/shared/filter-interactions.js#L709)) ran `translateText(...)` unconditionally on all option labels, turning authored surname `"Archive"` (`people/directory.js:29-104`) into `"Архив"` in Russian.

**Fix evidence (2026-12-07).** Added explicit `sharedFilterOptionIsLocalizable` and `sharedFilterOptionDisplayLabel` helpers in [filter-fields.js](../../src/shared/filter-fields.js#L439-L487) (also preserving `option.localize` in `sharedFilterOptions`), updated `filter-interactions.js` option/token rendering and search filtering, marked sentinel UI options (`people/directory.js`, `albums/filters-avatar.js`, `state-tree-core.js`) and UI category fields (`archive/archive-navigation.js`), and added `data-user-content` on authored combobox options, selected tokens, and active filter chips (`people/directory.js`, `notes/browser.js`, `archive/archive-library.js`, `albums/filter-popovers.js`). Verified with `RU` surname `"Archive"` regression assertions in [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs). Browser QA pending.

**Close-out (2026-12-08, #691).** The legacy translator was removed in #680, so option labels can no longer be value-translated; `sharedFilterOptionDisplayLabel` resolves sample labels through record provenance and shows authored labels as stored. Status unchanged until independent re-review.

---

## CR-040 - Toast helpers retranslate localized/authored text and lack migrated boundary

- **Severity:** Minor
- **Area:** Localization boundary, shared UI
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Toasts show display-ready text without retranslation; the actions label comes from `shared:toast.actionsLabel` (EN/RU).
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 2 controls review](reviews/2026-12-07-stage2-shared-mechanisms.md)

**Evidence.** `showActionToast` and `showToast` ([shared-actions.js:2898-2995](../../src/shared/shared-actions.js#L2898-L2995)) unconditionally ran `translateAttributeValue(...)` over migrated `i18nT(...)` outputs and authored notification titles (`app-shell.js:1186`) while leaving `aria-label="Notification actions"` hardcoded.

**Fix evidence (2026-12-07).** Added `{ translated = false }` support to `showActionToast` / `showToast` (and `action.translated`), marked `toast` with `data-i18n-migrated` and message spans with `data-user-content`, localized `aria-label` via `shared:toast.actionsLabel` in `locales/{en,ru}/shared.json`, and updated migrated `i18nT`/`localizedDataFieldValue` toast callers (`app-shell.js`, `entity-link-pickers.js`, `resource-picker-media.js`, `resource-picker-records.js`) to pass `{ translated: true }` while keeping legacy fallback for un-migrated modules. Verified in [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs).

**Close-out (2026-12-08, #691).** #680 removed toast retranslation together with the `translated` option and `data-i18n-migrated` markers; toasts show display-ready text verbatim and the actions label stays `shared:toast.actionsLabel`. Status unchanged until independent re-review.

---

## CR-041 - Repeated floating menu positioning across sort and page-size menus

- **Severity:** Minor
- **Area:** Shared controls
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). All three menus call `positionFloatingMenu`. An older second helper with overlapping arithmetic is recorded separately as CR-059.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 2 controls review](reviews/2026-12-07-stage2-shared-mechanisms.md)

**Evidence.** Floating viewport clamping and above/below placement arithmetic were duplicated across `bindPageSizeControl` (`shared-actions.js:1783-1785`), `rpEnhanceSortControl` (`resource-picker.js:232-234`), and `openAppSortMenu` (`inspector-sort.js:705-747`).

**Fix evidence (2026-12-07).** Extracted `positionFloatingMenu(menu, trigger, { align, preferAbove, margin, gap })` in [shared-actions.js](../../src/shared/shared-actions.js) and reused it across all three menus while preserving left/right alignment and single-field vs field+direction contracts. Browser QA pending.

---

## CR-042 - Album helpers scan photo collection per album instead of reading scoped index

- **Severity:** Minor
- **Area:** Read model, performance
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Counts, previews and selected membership read `projectMediaAlbumIndex`; `test-project-read-model.cjs` proves one photo pass for 20 albums by 1,000 photos. `getAlbumPhotoCount` still finds the album record in the album list, which scans albums, not photos.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 2 work package](reviews/2026-12-07-stage2-shared-mechanisms.md)

**Evidence.** `getAlbumPhotoCount`, `getAlbumPreviewPhoto`, and `getAlbumSelectedPhotoMembership` ([media-and-album-model.js:130-214](../../src/shared/media-and-album-model.js#L130-L214)) scanned project photos per album (`O(albums * photos)` across Albums library tiles and membership dialogs).

**Fix evidence (2026-12-07).** Added `projectMediaAlbumIndex(context)` in [project-read-providers.js](../../src/shared/project-read-providers.js) (`'media:albumIndex'` keyed on `['media', 'albums']`) and wired [media-and-album-model.js](../../src/shared/media-and-album-model.js) to consume it with fallback when loaded without `project-read-model.js`. Verified in [test-project-read-model.cjs](../../tests/people/test-project-read-model.cjs): `20` albums x `1,000` photos performed `1` linear pass (`1,000` photo reads vs `20,000`), preserved empty/foreign/partial membership parity, and rebuilt once cleanly on `markPrototypeSessionEdited('a', ['media'])`.

---

## CR-043 - Media-previews OpenSpec retains unsupported direct-file directory clause

- **Severity:** Minor
- **Area:** OpenSpec contract
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The direct-file phrase is gone from the media-previews spec. Similar stale wording in the family-tree spec is recorded as CR-060.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 2 work package](reviews/2026-12-07-stage2-shared-mechanisms.md)

**Evidence.** [media-previews spec:20](../../openspec/specs/media-previews/spec.md#L20) still allowed `"files within the direct-file application directory"`, contradicting [mediaPreviewLocalSource](../../src/shared/media-previews.js#L5-L15), `README.md`, and `AGENTS.md` (HTTP(S)-only).

**Fix evidence (2026-12-07).** Removed the stale direct-file directory phrase at [openspec/specs/media-previews/spec.md:20](../../openspec/specs/media-previews/spec.md#L20) so only local `blob:` / image `data:` URLs and same-origin HTTP(S) are permitted.

---

## CR-044 - Shared search intermediate IME state written before composition guard

- **Severity:** Minor
- **Area:** Shared search, IME composition
- **Status:** wontfix
- **Decision:** 2026-12-09, the founder accepted the risk (#703). Reason: the early state write deliberately keeps text being composed through a rerender. Search refreshes stay suppressed until `compositionend`, and the remaining background-rerender path is unreproduced and rare for EN/RU input.
- **Fixing agent:** local workspace agent, 2026-12-07 (investigation complete)
- **Found in:** [#309 Stage 2 work package](reviews/2026-12-07-stage2-shared-mechanisms.md)

**Evidence.** `handleSearchInput` ([app-shell.js:794-804](../../src/core/app-shell.js#L794-L804)) assigns `state[binding.stateKey] = input.value` before `if (binding.composing || event.isComposing) return;`.

**Investigation outcome (2026-12-07).** Verified [tests/search/test-shared-search-input.cjs:56-65](../../tests/search/test-shared-search-input.cjs#L56-L65) explicitly asserts `state.query === 'по'` during active IME composition while suppressing result renders (`renders === 1`) until `compositionend`, matching `person-search` spec requirement `"not publish intermediate IME composition"`. Audited all `bindSearchInput` callers and `app-shell.js:596-617` (`cancelSharedSearch()` in `renderApplicationShell`, navigation hotkeys ignore inputs): no user-initiated navigation or search path publishes partial IME state. Marked `deferred`; reopen only if a background timer or hotkey rerender is reproduced calling `render()` directly mid-composition before `compositionend`.

**Reviewer recommendation (2026-12-09, #703): accept. The founder accepted it the same day.** The code is unchanged, now at [app-shell.js:779-789](../../src/core/app-shell.js#L779-L789). The early state write is deliberate: it keeps the composing text in state, so a rerender that rebuilds the field does not lose what the user has typed. Search refreshes stay suppressed until `compositionend`. The remaining risk is that an unrelated background rerender during composition would filter by the text already visible in the field. Nobody has reproduced this, and EN/RU input rarely uses composition. Moving the write after the guard would trade that for losing typed text on such a rerender, so a fix is not worth it. The finding is valid, so withdrawing it does not fit either. The reopen trigger above still applies.

---

## CR-045 - Project settings and rename lacked sample-field provenance tracking

- **Severity:** Major
- **Area:** Localization boundary, Projects settings & rename
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Settings, the inline name overlay and the rename dialog resolve through field sessions; unchanged display text keeps the canonical value, and the authored mark is set only after validation and commit.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 3 slices 3.1/3.2 independent review](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7493979191) (`c9bb42a`)

**Evidence.** `getProjectSettingsDraft` initialized `name`/`description` with `localizedDataFieldValue`, while `saveProjectSettings` (`projects-view.js:942-1002`) wrote controls directly back to canonical records so cover-only saves could overwrite canonical English sample text with Russian display text; `openProjectNameOverlay` dropped localized sample display while removing `Tree -> History`.

**Fix evidence (2026-12-07).** Added seed-captured field provenance and explicit session helpers (`registerBuiltInSampleFieldOriginals`, `createLocalizedFieldSession`, pure `resolveLocalizedFieldSession`) in `runtime.js` (removed in #680) (initialized at seed points in [sample-data.js](../../src/seed/sample-data.js) and [seed-notes-records.js](../../src/seed/seed-notes-records.js)) and wired `getProjectSettingsDraft`, `projectSettingsHasUnsavedChanges`, `saveProjectSettings`, `openProjectNameOverlay` ([projects-view.js](../../src/modules/projects/projects-view.js)), and `openRenameProjectModal` ([shared-actions.js](../../src/shared/shared-actions.js)) so cover-only/unchanged saves preserve canonical records and `markBuiltInSampleFieldAuthored` runs only after validation and commit succeed (without dictionary reverse-lookup or `Tree -> History` replacement). Resolved via the `sample:` i18next namespace ([sample.json](../../locales/en/sample.json)) as part of the #555 sample localization foundation (2026-12-08). Verified in [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs), including invalid-name and failed-cover rejection cases. Independent re-review and browser QA pending.

**Close-out (2026-12-08, #691).** The provenance helpers moved from `runtime.js` to `src/localization/sample-provenance.js`; `runtime.js` was removed in #680. Sample-project checks elsewhere go through `isBuiltInSampleProject` (`92c5579`). Status unchanged until independent re-review.

---

## CR-046 - Person-photo picker upload token repeated across reopen and skipped invalid selections

- **Severity:** Major
- **Area:** Async/resource lifecycle, Albums picker
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). The upload id is module-wide and monotonic, is assigned before type and size validation, and superseded drafts are revoked.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 3 slices 3.1/3.2 independent review](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7493979191) (`c9bb42a`)

**Evidence.** `resetPersonPhotoPickerState` (`person-photo.js:8-26`) reset `uploadToken` to `0` on every session open, allowing late resolutions from an earlier open of the same person to match after reopen; `processPersonPhotoUpload` (`:722-737`) also returned early on unsupported MIME type or oversized files before advancing `uploadToken`.

**Fix evidence (2026-12-07).** Replaced per-session reset with a module-level monotonic `nextPersonPhotoUploadRequestId`, captured `picker` object identity, advanced `uploadToken` before validation checks, and checked `state.personPhotoPicker !== picker || !picker.open || picker.personId !== pickerPersonId || picker.uploadToken !== uploadToken` across both resolution and error branches (revoking only abandoned `draft` URLs) in [person-photo.js](../../src/modules/albums/person-photo.js). Verified in [test-upload-staging.cjs](../../tests/albums/test-upload-staging.cjs) across same-session, close/reopen, invalid-selection, and failure orderings. Independent re-review pending.

---

## CR-047 - Product Tour preview referenced deleted outside-click popover handlers

- **Severity:** Major
- **Area:** Popover lifecycle, Product Tour
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). No reference to the removed handlers remains; each preview assigns `ownedPreview` when it opens.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 3 slices 3.1/3.2 independent review](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7493979191) (`c9bb42a`)

**Evidence.** `geneoTourOpenPreview` (`product-tour.js:1030,1144`) called `document.removeEventListener('click', closePlacesFilterOnOutside)` and `closeTopbarPopoverOnOutside` after Slice 3.2 retired those handlers, throwing `ReferenceError` before `geneoTourRuntime.ownedPreview` was assigned.

**Fix evidence (2026-12-07).** Replaced removed outside-click handler removals with `abortPopoverDismissLifecycle(popover)` and assigned `geneoTourRuntime.ownedPreview` immediately upon opening preview popovers (`places-filters`, `tour-help`, `archive-filters`, `albums-filters`, `people-filters`) in [product-tour.js](../../src/features/product-tour/product-tour.js). Verified in [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs). Independent re-review and browser QA pending.

---

## CR-048 - Notes localized sample editing & RU_DATA collision provenance

- **Severity:** Major
- **Area:** Localization boundary, Notes editor
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). `localizedNoteBodyText` and `localizedNoteBodyDelta` require note-record provenance; `RU_DATA` is gone; the Notes retention check passes; Notes is in founder EN/RU QA (#689).
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 3 slices 3.1/3.2 independent review](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7493979191) (`c9bb42a`)

**Evidence.** Temporarily loading raw canonical note bodies in fallback/Quill regressed localized sample editing (`notes-model.js:2442+,2631+`), while `localizedNoteBodyText` (`runtime.js:1925-1943`) still authorized `RU_DATA` line translation by `projectId` alone without record/field provenance, translating newly authored colliding lines inside `p1`.

**Fix evidence (2026-12-07).** Updated `localizedNoteBodyText` and `localizedNoteBodyDelta` in `runtime.js` (removed in #680) to translate only unchanged seeded sample notes verified by `isUnchangedBuiltInSampleField('note', note, 'body', projectId)` (passing `note` across [browser.js](../../src/modules/notes/browser.js), [notes-model.js](../../src/modules/notes/notes-model.js), [profile.js](../../src/modules/people/profile.js), and [resource-picker-records.js](../../src/shared/resource-picker-records.js)) with shared line-level formatting transfer (`splitRichTextDeltaLines`, `mapRichTextLineFormatting`, `buildRichTextDeltaFromLines`, `transferLocalizedRichTextFormatting`), and updated `bindNotesBodyFallback` and `initializeNotesRichTextEditor` ([notes-model.js](../../src/modules/notes/notes-model.js)) to establish `notesRichTextRuntime.localizedBodySession` only when displayed text actually differs, preserve intentional formatting-only edits on canonical `bodyDelta` (keeping canonical text and sample eligibility intact across reload/EN/RU), ignore true no-op events, and transition intentional content edits to authored state cleanly with undo/redo. Also tightened [geneograph-board-files.js](../../src/modules/geneograph/geneograph-board-files.js) `importGeneographBoardFile` to cancel on project switch, module leave/re-enter, or same-module `geneoView`/board switch while awaiting `file.text()`. Verified in [test-notes-editor-retention.cjs](../../tests/notes/test-notes-editor-retention.cjs) and [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs). Independent re-review and browser QA pending.

**Follow-up (connected PR, 2026-12-07).** The [third independent review](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7494659657) confirmed startup and seed capture, but found that English formatting could mark text authored, translated range rounding could discard formatting, and equivalent Delta segments compared unequal. The follow-up preserves text provenance on format-only edits, compares equivalent runs, and replaces proportional mapping with exact same-text or uniform-line transfer. Partial original lines remain original; ambiguous partial translated formatting requires explicit adoption of the displayed note or cancellation. Tests extend real seed roundtrips and Notes editor formatting/history/choice cases.

**Sample catalog migration (2026-12-08).** Consolidated all sample provenance across `runtime.js` (seed points `sample-data.js`, `seed-geneograph-collections.js`, `seed-boards.js`, `seed-archive-records.js`, `seed-notes-records.js`) and switched `localizedBuiltInSampleField`, `localizedNoteBodyText`, `localizedNoteBodyDelta`, `rpRecordPickerLabel` (`resource-picker-records.js`), `treePersonDisplayNames` (`tree-view.js`), `treeSettingsPersonName` (`state-tree-core.js`), and `personSearchHaystack` (`person-name-helpers.js`) to i18next `sample:<section>.<id>.<field>` lookup (`locales/{en,ru}/sample.json`), removing `rpRecordPickerSampleLabels`, `treeSampleNames`, and `RU_DATA` note-body line matching while preserving PR #666 Delta formatting/consent semantics.

**Sample foundation review fixes (2026-12-08, addressing `#309#issuecomment-7513587407` & remaining ownership/search findings).** Updated `createLocalizedFieldSession` (`runtime.js`) to read `originalValue` through `readSampleRecordField(record, fieldName, kind)`; updated `readSampleRecordField` to traverse ID-keyed nested arrays (`attributes.<id>`, `events.<id>`, `checklist.<id>`) and board `diagram.{people,nodes,assets}` objects; migrated the 7 nested `attributes`/`events` keys in `locales/{en,ru}/sample.json` from positional indices to stable record IDs; tightened `resolveAuthoritativeSampleOwner`, `builtInSampleRecordContainers`, and `builtInSampleNestedObjects` so records missing `projectId`, deleted/removed seed records, replaced nested objects with matching ID/value, `projectId` mismatches, detached copies, and mismatched `currentValue` are all rejected; added `projectId: person.projectId` and `spouseSurnameOwner` identity resolution in `tree-seed-model.js` / `tree-view.js`; added O(1) `localizedBuiltInSamplePlaceAlias` in `runtime.js` reused by `personSearchHaystack` (removing the per-person `sampleData.places.find()` scan in `people/directory.js` while restoring linked-place Russian search across shared pickers); and kept generated `"Unknown father"` placeholder labels separated from authored/sample name lookup in `rpRecordPickerLabel`. Verified against all 334 real seeded catalog keys, nested edit sessions, reorder stability, ownership/removal/replacement bypasses, linked-place vs free-text search, unknown-father picker labels, and Tree card/spouse projections (`fixed-pending-verification`). Independent review and founder QA remain pending.

**Stage 3 Slice 3.3 — People + shared Insights presentation (2026-12-08, `fixed-pending-verification`).** Registered `people` namespace (`locales/{en,ru}/people.json`, `GENEO_I18N_NAMESPACES`, `project.inlang/settings.json`), added identity-verified `peopleDisplayPersonName` / `peopleDisplayPersonSegment` / `peopleDisplayPlaceEvent` helpers (`src/shared/person-name-helpers.js`), and migrated `directory.js`, `controls.js`, `filter-popovers.js`, `profile.js` (leaving unmigrated Family Tree Slice 3.4 helpers outside `data-i18n-migrated`), `person-form-fields.js`, `person-repeatable-facts.js`, `person-editor.js`, `relationship-editor.js` (consolidating duplicate parent-edge validation into `validateParentEdge`), `review-center.js`, presentation-time `project-insights.js` formatting (keeping canonical scan strings intact), and approved hero/insights lines in `person-panel.js`. Replaced `localizedDataFieldValue`/`collectLocalizedDataFieldValue` and `localizeUI` calls in People with `createLocalizedFieldSession`/`resolveLocalizedFieldSession`, post-commit `markBuiltInSampleFieldAuthored`, `data-i18n-migrated`, and `data-user-content`. Verification completed via updated regression suites, catalog validation, global-load contract, and Rollup build; independent review and founder browser QA remain pending before Slice 3.4.

**Close-out (2026-12-08, #691).** `localizedNoteBodyText`/`localizedNoteBodyDelta` live in `src/localization/sample-provenance.js`; `RU_DATA` was removed in #680, so note bodies localize only through `sample:` keys. Profile linked notes use the same owners (`3b95ddf`). Status unchanged until independent re-review.

---

## CR-049 - Bundled startup TDZ on sampleData and uncaptured 12 seeded sample notes

- **Severity:** Critical
- **Area:** Script initialization order, seed provenance
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). A scan of every script that loads before `seed/sample-data.js` in `src/index.html` found no top-level `sampleData` use (the default parameter in `sample-provenance.js` is evaluated lazily). All five seed scripts register after they populate. The concatenated bundle-order test passes, and founder EN/RU QA (#689) ran the built app. The reviewer did not start `bin/app.js` separately.
- **Fixing agent:** local workspace agent, 2026-12-07
- **Found in:** [#309 Stage 3 slices 3.1/3.2 second independent review](https://github.com/geneograph-team/geneograph-prototype/issues/309#issuecomment-7494349519) (`3443378`)

**Evidence.** Eager `if (typeof sampleData !== 'undefined') registerBuiltInSampleFieldOriginals(sampleData);` at the bottom of `localization/runtime.js` preceded `seed/sample-data.js`'s `const sampleData` in Rollup's concatenated `app.js` bundle (`src/index.html:78-79`), throwing `ReferenceError: Cannot access 'sampleData' before initialization` at startup; additionally, `seed/sample-data.js` started `sampleData.notes = []` while `seed/seed-notes-records.js` (`src/index.html:185`) later populated the 12 canonical Whiskerfield notes with no post-load registration.

**Fix evidence (2026-12-07).** Removed eager `sampleData` evaluation from `runtime.js` (removed in #680) and removed the lazy `builtInSampleFieldOriginals.size === 0` fallback inside `isUnchangedBuiltInSampleField`, keeping explicit registration after seed initialization in [sample-data.js](../../src/seed/sample-data.js) and adding post-population registration at the end of [seed-notes-records.js](../../src/seed/seed-notes-records.js). Verified via real concatenated bundle-order test covering all 12 seeded Whiskerfield notes in [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs) and built `bin/app.js` startup smoke verification. Independent re-review and founder browser QA pending.

**Close-out (2026-12-08, #691).** Seed capture lives in `src/localization/sample-provenance.js` with explicit registration at each seed point; `runtime.js` was removed in #680. Occupation `company` capture was added in `9a0ac98`. Status unchanged until independent re-review.

---

## CR-050 - Selecting a localized sample Place creates a duplicate

- **Severity:** Major
- **Area:** Localization boundary / records
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). `placeTextMatches` and `findExactPlaceMatch` accept the localized sample name, and `resolvePlaceInputValue` stores the canonical name and links the existing Place.
- **Fixing agent:** local workspace agent, 2026-12-08
- **Found in:** [#309 Slice 3.3 review](https://github.com/geneograph-team/geneograph-prototype/issues/309) (`ecbdff2`)

**Evidence.** Place resolution compared the field text only with canonical names. A Russian user who picked a localized Whiskerfield Place saved the localized text, which matched no Place, so a new Place was created.

**Fix evidence (2026-12-08).** Added `placeLocalizedDisplayText` and `placeTextMatches` in [state-tree-core.js](../../src/core/state-tree-core.js); `findExactPlaceMatch` and `resolvePlaceInputValue` accept the localized display name and store the canonical name. The combobox clears a selection only when the text no longer matches that Place. People editors share `peopleReadPlaceInput` + `resolvePlaceAssignment`. Independent re-review and founder browser QA pending.

**Close-out (2026-12-08, #691).** Owners unchanged; no legacy place translation remains after #680. Status unchanged until independent re-review.

---

## CR-051 - Place and geocoder names use legacy value translation

- **Severity:** Major
- **Area:** Localization boundary
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). No `localizedDataFieldValue` or `collectLocalizedDataFieldValue` remains in `src/`; geocoder names are inserted as returned.
- **Fixing agent:** local workspace agent, 2026-12-08
- **Found in:** [#309 Slice 3.3 review](https://github.com/geneograph-team/geneograph-prototype/issues/309) (`ecbdff2`)

**Evidence.** The place combobox and geocoder paths called `localizedDataFieldValue`/`collectLocalizedDataFieldValue`, which translate any value that matches dictionary text, including authored and geocoded names.

**Fix evidence (2026-12-08).** Options and selections use the provenance-checked `placeLocalizedDisplayText`; geocoder names are inserted as returned. Date-label calls in the same file are unchanged and remain for the Slice 3.4 owner. Independent re-review and founder browser QA pending.

**Close-out (2026-12-08, #691).** `localizedDataFieldValue`/`collectLocalizedDataFieldValue` were removed in #680 and date labels moved to catalog keys. Status unchanged until independent re-review.

---

## CR-052 - Sample search aliases cover only the full name

- **Severity:** Minor
- **Area:** Localization boundary / search
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). `personSearchHaystack` adds an alias per unchanged name segment and for birth and death places; the search checks pass.
- **Fixing agent:** local workspace agent, 2026-12-08
- **Found in:** [#309 Slice 3.3 review](https://github.com/geneograph-team/geneograph-prototype/issues/309) (`ecbdff2`)

**Evidence.** `personSearchHaystack` added one localized full-name alias, so partial localized searches failed on prefix, middle or surname parts.

**Fix evidence (2026-12-08).** Aliases are added per name segment and for birth/death places through `localizedBuiltInSampleField`/`localizedBuiltInSamplePlaceAlias`, deduplicated against raw values. Covered by [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs) and [test-person-search.cjs](../../tests/people/test-person-search.cjs). Independent re-review and founder browser QA pending.

**Close-out (2026-12-08, #691).** Search aliases use the shared owners only; no legacy path remains after #680. Status unchanged until independent re-review.

---

## CR-053 - Placeholder parent label is text-matched and not localized

- **Severity:** Minor
- **Area:** Localization boundary
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). `isUnnamedFatherPlaceholder` uses `meta.placeholderRole` and empty name parts, and the label comes from `people:editor.unknownFather` (EN/RU). The Geneograph board keeps its own text-matched placeholder, recorded as CR-061.
- **Fixing agent:** local workspace agent, 2026-12-08
- **Found in:** [#309 Slice 3.3 review](https://github.com/geneograph-team/geneograph-prototype/issues/309) (`ecbdff2`)

**Evidence.** The placeholder father was recognized by the literal English name and rendered in English in both languages.

**Fix evidence (2026-12-08).** `isUnnamedFatherPlaceholder` uses `meta.placeholderRole` and empty name parts; the label comes from `people:editor.unknownFather` (EN/RU). Independent re-review and founder browser QA pending.

**Close-out (2026-12-08, #691).** Unchanged by #680; shared pickers now name people through `peopleDisplayPersonName` (`1bb47eb`), which uses the same placeholder rule. Status unchanged until independent re-review.

---

## CR-054 - Insights canonical text depends on UI language

- **Severity:** Minor
- **Area:** Localization boundary / Insights
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). Summary and evidence render with `lng: 'en'`; the English-text-to-key maps are gone; the Insights check passes.
- **Fixing agent:** local workspace agent, 2026-12-08
- **Found in:** [#309 Slice 3.3 review](https://github.com/geneograph-team/geneograph-prototype/issues/309) (`ecbdff2`)

**Evidence.** `resolveInsightEventLabel` ignored the identity translator and used `peopleText`, so `makeInsightFinding` stored Russian event labels in the canonical English summary when scanned in Russian. Presentation mapped English template text to keys through four lookup maps.

**Fix evidence (2026-12-08).** Rules emit semantic `review.findings.templates.*` and `roles.*` keys. Stored summary/evidence render with `lng: 'en'`; presentation renders the same keys in the UI language; the English→key and title→rule maps are removed. Covered by [test-project-insights.cjs](../../tests/projects/test-project-insights.cjs). Independent re-review and founder browser QA pending.

**Close-out (2026-12-08, #691).** Unchanged by #680. Status unchanged until independent re-review.

---

## CR-055 - Unchanged Geneograph person dialog save rewrites vitals

- **Severity:** Major
- **Area:** Records, Geneograph board people
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). An unchanged save closes before `geneoPushHistory`; `geneoApplyPersonFormValues` replaces only changed vitals; the sync transaction check passes.
- **Fixing agent:** local workspace agent, 2026-12-09
- **Found in:** [#692](https://github.com/geneograph-team/geneograph-prototype/issues/692) investigation

**Evidence.** Opening the board person dialog and saving without changes pushed an undo step, set a linked person's `syncState` to `modified` and replaced `birth`/`death` with the form values. In Russian every sample board person's date `originalText` became Russian (`05.05.1954` → `05 мая 1954`), and every save, changed or not, dropped vital fields the dialog does not edit (`address`, `cause`). Reproduced on all 20 people of the seeded board.

**Fix evidence (2026-12-09, `c2d746b`).** `geneoPersonFormChangedFacts` compares the edited facts with the sync review comparator (`geneoReviewFact`/`geneoReviewFactEquals`); no changed fact closes the dialog without writing. `geneoApplyPersonFormValues` replaces only changed vitals and keeps unedited fields; a place-only change keeps the stored date text. Browser rerun: 0 of 20 unchanged saves wrote anything; a middle-name edit changed only that name and `syncState`. Covered in [test-sync-transactions.cjs](../../tests/geneograph/test-sync-transactions.cjs). Independent re-review pending.

---

## CR-056 - Geneograph exports can mix board revisions

- **Severity:** Minor
- **Area:** Async export consistency
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). PNG and SVG exports assert the revision right before download; the board file captures metadata, viewport and portrait ids before its first await. Edits are detected through `modifiedAt`, which `touchGeneographBoard` sets.
- **Fixing agent:** local workspace agent, 2026-12-09
- **Found in:** [#692](https://github.com/geneograph-team/geneograph-prototype/issues/692) investigation

**Evidence.** PNG and SVG exports compute bounds and then await fonts, images and the logo while reading the live board; editing is not blocked, so an edit, undo or board switch in that window produced an image mixing revisions. The `.ggboard` export cloned the diagram first but read the title, description, viewport and Tree portrait ids after its awaits. Project data is not affected.

**Fix evidence (2026-12-09, `8ffeef6`).** `geneoExportBoardRevision`/`geneoAssertExportBoardRevision` stop a PNG or SVG export before download when the selected board, its diagram object or `modifiedAt` changed, with `geneograph:export.errors.changed` (EN/RU). The board file captures its metadata, viewport and portrait ids with the diagram. Covered in [test-png-export-direct.cjs](../../tests/geneograph/test-png-export-direct.cjs); browser check: unchanged exports succeed, a touch during export returns `export.errors.changed`. Independent re-review pending.

---

## CR-057 - Product tour entry bypasses unsaved-edit guards

- **Severity:** Major
- **Area:** Unsaved edits, navigation
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). All four entry points (Help, Settings, first-visit invitation and restart) go through `runAfterWorkspaceLeaveGuard` with `alwaysCheckModuleGuards`.
- **Fixing agent:** local workspace agent, 2026-12-09
- **Found in:** [#692](https://github.com/geneograph-team/geneograph-prototype/issues/692) investigation

**Evidence.** Help and Settings started the tour by setting `state.activeModule` directly. The origin is restored only when the tour is skipped before its first step, so after any step closing or finishing it left unsaved Projects settings (module-level draft), Archive file and Albums photo edits discarded without a prompt. Reproduced with an unsaved project name.

**Fix evidence (2026-12-09, `ae3eaf3`).** `startGeneoProductTour` runs `runAfterWorkspaceLeaveGuard` with `alwaysCheckModuleGuards` before `startGeneoProductTourCommit`, so the existing keep editing, discard or save prompts apply. Browser check: the settings prompt appears, Keep editing keeps the draft, Discard starts the tour, a clean workspace starts it directly. Covered in [test-i18n-foundation.cjs](../../tests/shared/test-i18n-foundation.cjs). Independent re-review and founder QA pending.

---

## CR-058 - Imported board file identifiers reach markup unescaped

- **Severity:** Major
- **Area:** Security, Geneograph board files
- **Status:** verified
- **Verified:** 2026-12-09 at `464d00a` (#703). `GENEO_BOARD_FILE_ID_PATTERN` excludes quotes, angle brackets, `&` and whitespace and applies to all five collections; cross-references must resolve to those sets; `check-project-data-contract.cjs` covers all five.
- **Fixing agent:** local workspace agent, 2026-12-09
- **Found in:** [#693](https://github.com/geneograph-team/geneograph-prototype/issues/693) review

**Evidence.** `validateGeneographBoardFile` accepted any non-empty string of up to 160 characters as an asset, person, family, node or connection identifier. The board canvas interpolates node identifiers into `data-*` and `id` attributes as internal tokens. In the browser, importing a `.ggboard` file whose node IDs held `"'><img onerror=...>` created live elements and ran the handler (20 of 20 nodes) as soon as the board opened.

**Fix evidence (2026-12-09).** Board-file identifiers must match `GENEO_BOARD_FILE_ID_PATTERN` (`^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$`), the shape of every app-created ID. Otherwise the import is rejected with the existing `identifiers` error before anything is stored. The browser rerun rejected the crafted file, imported the clean export unchanged and ran no handlers. Covered for all five ID collections in [check-project-data-contract.cjs](../../tests/projects/check-project-data-contract.cjs). Independent re-review pending.

---

## CR-059 - Two floating-menu positioning helpers

- **Severity:** Nit
- **Area:** Shared controls, simplicity
- **Status:** fixed-pending-verification
- **Found in:** [2026-12-09 fix verification](reviews/2026-12-09-fix-verification.md) (`464d00a`)

**Evidence.** CR-041 added `positionFloatingMenu` ([shared-actions.js:1732](../../src/shared/shared-actions.js#L1732)) for the sort and page-size menus. The older `positionAnchoredActionMenu` ([shared-actions.js:1691](../../src/shared/shared-actions.js#L1691), 16 callers) already clamps a menu to the viewport and places it below or above its anchor. The two helpers differ in alignment preference, `preferAbove`, point anchoring and maximum-size limits.

**Fix guidance.** Consider one positioning owner with the union of the options, when the shared-actions owner split (#708) touches these menus. Do not merge them without checking each caller's alignment and flip behavior.

**Acceptance checks.** One helper serves both caller groups; sort, page-size and action menus keep their placement at viewport edges.

**Fix evidence (2026-12-09, #708).** `positionFloatingMenu` is removed. `positionAnchoredActionMenu` in [anchored-menus.js](../../src/shared/anchored-menus.js) gained `align` (`'end'` by default, or `'left'`/`'right'`) and `preferAbove`. Each axis tries its candidates in order and clamps the first one when none fits, which reproduces both former helpers' choices. The page-size and two sort menus now call it. Two edge behaviors change for those three menus only. They get the same viewport `max-width`/`max-height` limit with scrolling as the action menus. And a sort menu that fits neither below nor above is clamped toward its trigger instead of the top margin. In the browser at 1024 x 768, the project action menu (end-aligned, flipped above), the People page-size menu (left-aligned, above, clamped at the right edge) and the People sort menu (right-aligned, below) kept their placement. The build and the full suite (88 checks) pass.

---

## CR-060 - Family Tree spec describes unsupported direct-file access

- **Severity:** Minor
- **Area:** OpenSpec contract
- **Status:** fixed-pending-verification
- **Fixing agent:** local workspace agent, 2026-12-09
- **Found in:** [2026-12-09 fix verification](reviews/2026-12-09-fix-verification.md) (`464d00a`)

**Evidence.** [family-tree spec:200](../../openspec/specs/family-tree/spec.md#L200) says that packaged photos "can fall back to initials when the app runs under Edge direct-file access". Direct `file://` opening is unsupported ([AGENTS.md](../../AGENTS.md) section 1, README). CR-043 removed the same kind of clause from the media-previews spec only.

**Fix guidance.** Remove the direct-file sentence or restate it for supported HTTP(S) operation. Check whether the "hosted/direct-file mode" wording in the application-diagnostics spec still describes a live diagnostic value before you change it.

**Acceptance checks.** No maintained spec promises behavior under direct-file access; strict OpenSpec validation passes.

**Fix evidence (2026-12-09).** Removed the direct-file sentence from [family-tree spec:200](../../openspec/specs/family-tree/spec.md#L200); it now says bundled portraits are supported over local and hosted HTTP(S). The application-diagnostics "hosted/direct-file mode" wording is unchanged, because `application-performance.js` still reports `directFile` as a live diagnostic value when the protocol is `file:`. A later documentation audit found remaining direct-file support promises in the browser-bundling, interface-theme and Places specs. These are reconciled to HTTP(S) in the documentation closeout, along with the Family Tree fallback scenario and artifact-identity wording. Unsupported-protocol diagnostic detection is retained. Strict validation and independent verification remain pending for this follow-up.

---

## CR-061 - Board "unknown father" is stored and matched as English name text

- **Severity:** Minor
- **Area:** Localization boundary, Geneograph board people
- **Status:** fixed-pending-verification
- **Fixing agent:** local workspace agent, 2026-12-09
- **Found in:** [2026-12-09 fix verification](reviews/2026-12-09-fix-verification.md) (`464d00a`)

**Evidence.** When a board relative is added with an unknown father, the father is stored as a board person with `names.first: 'Unknown father'` ([geneograph-relative-picker.js:480](../../src/modules/geneograph/geneograph-relative-picker.js#L480)). The board then shows the localized label only when that literal text matches ([geneograph-model.js:1933](../../src/modules/geneograph/geneograph-model.js#L1933)). CR-053 replaced exactly this pattern for project people with `meta.placeholderRole` and empty name parts. Verified by reading. Not run: what happens when the placeholder is synced to the Family Tree or saved in a `.ggboard` file. The reviewer expects a Tree person literally named "Unknown father" without a placeholder role, shown in English in Russian.

**Fix guidance.** Give the board placeholder the same role marker and empty name parts as project people, and carry the role through Tree sync. Keep board files that already hold the literal name readable.

**Acceptance checks.** A new board unknown father shows the localized label in EN and RU. A user-typed name "Unknown father" stays as typed. Sync to the Tree keeps the placeholder role. Existing board files still import.

**Fix evidence (2026-12-09).** The relative picker now stores the generated father with empty name parts and `placeholderRole: 'father'`. `geneoBoardUnnamedFatherPlaceholder` (geneograph-model.js) recognizes it by role, and `geneoPersonDisplayNames` gives it the `geneograph:person.unknownFather` label, so cards, labels and the person dialog show it in EN and RU. `geneoPersonCanonicalName` returns the language-independent "Unknown father", matching `formatPersonFullName` for a Tree placeholder, so board-file re-import keeps the link. Board-to-Tree sync sets `meta.placeholderRole` on the new Tree person (`geneoTreeImportNewPerson`). Adding a Tree placeholder to a board sets the board role. Typing any name part clears the role, in the person dialog and in the Sync review. Board normalization keeps the role, and `validateProjectBoard` accepts `mother` or `father` only. A name typed as "Unknown father" with no role is now shown as typed. That includes boards saved before this fix, which still import unchanged. Checked by: `test-i18n-foundation.cjs` (role label in RU, canonical name, typed text unchanged, role cleared once named), `check-project-data-contract.cjs` (valid and invalid board roles), the full suite (90 checks), and an in-browser check of normalization, the RU/EN labels and the Tree person created by sync. Not run: founder QA of the add-relative and Sync flows in the editor.

---

## Closed findings

CR-002 through CR-007 were verified on 2026-12-03 in `776c0f8`. Their entries stay above for traceability, including the original evidence and guidance. New verified findings are listed here with the verification date and report link.

- CR-016: verified 2026-12-07 at `ab6014b`.
- CR-008 to CR-015, CR-017 to CR-043 and CR-045 to CR-058: verified 2026-12-09 at `464d00a` ([report](reviews/2026-12-09-fix-verification.md), #703).
