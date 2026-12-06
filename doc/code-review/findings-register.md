# Findings register

Canonical list of code-quality findings. The register is live: fixing agents update status and evidence here; dated reports in [reviews/](reviews/) stay immutable. Process, severity definitions and scoring are in [README.md](README.md).

**Open findings:** 5 - 1 major, 3 minor, 1 nit. **Verified findings:** 6, closed by the documentation and OpenSpec reconciliation in `776c0f8`.

## Status legend

`open` - recorded, unclaimed. `claimed` - a fixing agent took it. `fixed-pending-verification` - fix reported, awaiting reviewer confirmation. `verified` - closed by the reviewer. `wontfix` - founder accepted the risk. `deferred` - valid, out of current scope. `superseded` - replaced.

## Findings index

| ID | Severity | Area | Status | Location | Summary |
| --- | --- | --- | --- | --- | --- |
| CR-001 | Major | Accessibility | open | `src/shared/resource-picker.css:136-140` | Shared picker search input has no visible focus indicator |
| CR-002 | Minor | Documentation | verified | `README.md:101` | README repeated a superseded "local agents must not use Git" rule |
| CR-003 | Minor | Documentation | verified | `openspec/config.yaml:4` | OpenSpec context claimed the project has no build step |
| CR-004 | Minor | Documentation | verified | `README.md:105`, `README.md:111`, `doc/browser-geocoder-setup.md:70` | Three links targeted renamed design-guide anchors |
| CR-005 | Minor | Documentation | verified | `doc/design-document.md:3` | Design guide described settlement filtering as "being verified" after #349 closed |
| CR-006 | Major | OpenSpec contract | verified | `openspec/specs/gedcom-import/spec.md:76` | Requirement had no scenario and failed strict validation |
| CR-007 | Minor | OpenSpec hygiene | verified | `openspec/specs/*/spec.md` | 16 specs failed `--strict` on long-requirement warnings; policy was undecided |
| CR-008 | Minor | CSS cascade | open | `src/core/foundation.css:3713` | 95 `!important` declarations invert normal cascade ownership |
| CR-009 | Minor | Standards enforcement | open | `package.json:9-14` | No check protects the shared-global load contract or formatting |
| CR-010 | Minor | Security/maintainability | open | `src/shared/shared-actions.js:2991` | 222 raw `innerHTML` sinks rely on convention-only escaping |
| CR-011 | Nit | Diagnostics | open | `src/modules/geneograph/geneograph-pickers.js:3169` | Bare `console.error(error)` without module context |

---

## CR-001 - Shared picker search has no visible focus indicator

- **Severity:** Major
- **Area:** Accessibility, shared controls
- **Status:** open
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** [resource-picker.css](../../src/shared/resource-picker.css#L136-L140) removes both the outline and box-shadow on `.rp-search input:focus` and `:focus-visible` with `!important`. The input is borderless and transparent at [resource-picker.css:597-606](../../src/shared/resource-picker.css#L597-L606). The global visible-focus rule at [foundation.css:197](../../src/core/foundation.css#L197) is therefore overridden, and no `.rp-search:focus-within` rule exists in any of the 36 stylesheets (verified by repository-wide search).

**Follow-up evidence (2026-12-06, source at `eba89c1`).** The actual [picker markup](../../src/shared/resource-picker.js#L424) uses a label with both `.app-search-field` and `.rp-search`. The existing [shared control rule](../../src/shared/controls.css#L146-L150) sets the wrapper border color on `:focus-within`. The absence of a picker-specific rule does not establish that focus is invisible. This is a plausible false positive; verify the rendered wrapper indicator and contrast in both themes before proposing any CSS change. The original evidence is retained above and the finding stays open pending browser verification.

**Potential impact.** If the wrapper's treatment is absent or not sufficiently visible, keyboard users may lose their position in shared picker dialogs. This would violate the visible-focus requirement in [AGENTS.md](../../AGENTS.md) section 5 and WCAG 2.4.7. No browser result is claimed here.

**Fix guidance.** First verify the existing wrapper treatment; if it is sufficient, record evidence and let the independent reviewer resolve the finding without a CSS change. Otherwise give the field an observable focus treatment. The smallest consistent options are a container ring such as `.rp-search:focus-within { outline: 2px solid var(--brand-green-300); outline-offset: -2px; }`, or removing the `outline: none` override and letting the global ring apply. Reuse the established focus token and placement from `controls.css` rather than inventing a new color.

**Acceptance checks.**
- Static: trace the picker markup and matching focus/focus-within rules, including shared wrapper styles, specificity and focus tokens.
- Keyboard: tab into the picker search in Notes, Albums, Archive and Places; focus is visible in light and dark themes.
- Localization: the ring and layout hold in English and Russian.
- Founder browser QA handles the visual confirmation; do not claim it performed without a result.

**Do not.** Remove the global `:focus-visible` rule, rely on a border color alone without checking contrast, or suppress the focus ring elsewhere to match.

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
- **Status:** open
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** There are 95 `!important` declarations across 16 stylesheets. 41 sit in [foundation.css](../../src/core/foundation.css#L3713), largely responsive overrides of module layout (`body.mobile-details-open ... { display:none!important }` at [:3713](../../src/core/foundation.css#L3713), the mobile choice sheet at [:3725-3738](../../src/core/foundation.css#L3725-L3738), and sidebar visibility at [:3812](../../src/core/foundation.css#L3812) and [:3837](../../src/core/foundation.css#L3837)). 13 more are in [resource-picker.css](../../src/shared/resource-picker.css#L34), and the rest are spread across module stylesheets.

**Impact.** `foundation.css` loads before feature styles, so it must use `!important` to win. That makes later feature rules unpredictable and pushes future authors toward more overrides, contrary to the ownership rule in [AGENTS.md](../../AGENTS.md) section 5. The mobile states are legitimate; the mechanism is the problem.

**Fix guidance.** Document the responsive exception at the foundation owner, and replace feature-level `!important` with properly scoped selectors in the owning stylesheet where it is safe. Treat the foundation responsive block as an accepted exception unless a lower-risk alternative is designed and verified. Do not run a blanket removal.

**Acceptance checks.** The exception is documented where CSS ownership is described; the count of non-exception `!important` declarations decreases or stays justified; founder browser QA confirms mobile sheets, drawers and inspectors are unchanged.

---

## CR-009 - No check protects the shared-global load contract

- **Severity:** Minor
- **Area:** Standards enforcement
- **Status:** open
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** A scan of the 149 application scripts in `src/index.html` found 3,908 top-level bindings and zero collisions, so the contract currently holds. Nothing enforces it: [package.json:9-14](../../package.json#L9-L14) has no lint script, no linter dependency, and the `test` script intentionally fails. The `.markdownlint*.yaml` files exist without an installed linter. A duplicate `const` or `let` in two concatenated scripts is a load-time `SyntaxError` that blanks the application.

**Impact.** The architecture's most fragile invariant depends on author discipline alone, and a failure appears only at runtime. Mixed formatting and drifting conventions have the same unprotected status.

**Fix guidance.** Prefer a small maintained check under `tests/shared/` that parses `src/index.html`, collects top-level declarations, and fails on a duplicate binding; it runs without changing the build pipeline and needs no new dependency. Formatting enforcement and a Markdown link check are optional follow-ups. Any change to `rollup.config.js` or CI is a protected operation and needs separate founder approval.

**Acceptance checks.** The check fails on a synthetic duplicate added temporarily and passes on the current tree; the suite is listed in the tests documentation; no build or workflow file changes without approval.

---

## CR-010 - Raw HTML sinks rely on convention-only escaping

- **Severity:** Minor
- **Area:** Security, maintainability
- **Status:** open
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** Source contains 222 `.innerHTML` assignments, one shared `escapeHtml` helper at [shared-actions.js:2991](../../src/shared/shared-actions.js#L2991), and exactly one sanitizer, `sanitizeImportedDocumentHtml` at [archive-documents.js:34-40](../../src/modules/archive/archive-documents.js#L34-L40), which wraps `DOMPurify.sanitize` for imported DOCX. Sampled sinks escape record fields correctly, and the GEDCOM and DOCX import paths pass text through the shared helper or the sanitizer. There is no static check or lint rule against adding an unescaped interpolation of imported or user-edited text.

**Impact.** Imported names, notes and descriptions are untrusted input. One missed escape in a future template becomes stored script execution in a prototype that handles real research files, and reviewers have no cheap way to notice. The single sanitizer is correct but is a narrow boundary for a large HTML surface.

**Fix guidance.** State the escaping policy where rendering conventions belong: interpolated record or label text passes `escapeHtml` or a translated-text helper; new code prefers `textContent`/`createElement`; raw HTML is limited to reviewed builders. Optionally maintain a short allowlist of sanctioned raw sinks. Do not mass-rewrite existing templates.

**Acceptance checks.** The policy is documented; a sample audit of the changed area finds no unescaped record fields; any new raw sink in the change is justified in review.

---

## CR-011 - Bare `console.error` without context

- **Severity:** Nit
- **Area:** Diagnostics
- **Status:** open
- **Found in:** [2026-12-03 baseline](reviews/2026-12-03-baseline.md)

**Evidence.** [geneograph-pickers.js:3169](../../src/modules/geneograph/geneograph-pickers.js#L3169) calls `console.error(error)`. The other 25 console calls in `src/` carry a module-prefixed message.

**Impact.** A diagnostic without a module prefix is hard to attribute when several features log during one session. No behavioral effect.

**Fix guidance.** Add a short prefixed message, matching the surrounding convention.

**Acceptance checks.** The call includes a module-context string; no new bare console calls appear in the change.

---

## Closed findings

CR-002 through CR-007 were verified on 2026-12-03 in `776c0f8`. Their entries stay above for traceability, including the original evidence and guidance. New verified findings are listed here with the verification date and report link.
