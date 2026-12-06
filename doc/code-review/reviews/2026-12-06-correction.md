# Baseline correction - 2026-12-06

Correction to the [2026-12-03 baseline](2026-12-03-baseline.md), issued after the repository added [code-style.md](../../code-style.md) and completed the PixiJS-first renderer cutover. The original report stays unchanged; this note records what changed and the corrected score.

| Field | Value |
| --- | --- |
| Date | 2026-12-06 |
| Reviewer | Independent review agent (lead) |
| Head reviewed | `08e35ad` on `default`, clean tree |
| Scope | Re-verification of the baseline's open findings and one withdrawal |
| Corrected score | **76/100** |
| Confidence | Medium |

## CR-001 withdrawn

The original finding claimed the shared picker search had no visible focus indicator because the input's outline was suppressed. That evidence inspected the input rules only. The rendered control is the wrapper:

- [resource-picker.js:424](../../../src/shared/resource-picker.js#L424) puts `app-search-field` and `rp-search` on the same label element.
- [controls.css:147](../../../src/shared/controls.css#L147) changes that wrapper's border color on `:focus-within`.
- [foundation.css:66](../../../src/core/foundation.css#L66) resolves the focus token to the primary brand color.

The claim is therefore not supported as written, and the finding is withdrawn. Whether a one-pixel border change is sufficiently visible in both themes was not measured and is not asserted here. A browser result showing no discernible change, or a measured contrast failure, may justify a new finding; the withdrawn entry must not be reopened without that evidence.

This matches the caution now recorded in the review charter: an `!important` declaration or a suppressed input outline is an investigation lead, not a defect without the rendered path.

## Open findings re-verified at this head

| ID | Status | Current evidence |
| --- | --- | --- |
| CR-008 | open | 99 `!important` declarations (95 at baseline), 41 in `foundation.css` |
| CR-009 | open | No lint, global-contract or aggregate test gate in `package.json` |
| CR-010 | open | 223 `innerHTML` assignments (222 at baseline); one sanitizer; `escapeHtml` at `shared-actions.js:2998` |
| CR-011 | open | Bare `console.error(error)` still at `geneograph-pickers.js:3169` |

CR-001 no longer counts as open. The register header, index and entry now record it as withdrawn.

## Score correction

The baseline score included a Major accessibility finding for CR-001. Withdrawing it raises the localization and accessibility dimension from 2.5 to 3.5, which moves the weighted total from 73.125 to 75.625, reported as **76/100**. The verdict stays "Healthy with remediation": standards enforcement (CR-009) and the escaping policy (CR-010) remain open, and the count drift in CR-008 and CR-010 is small but in the wrong direction.

## Repository changes that affect the review plan

- The PixiJS-first renderer cutover on 2026-12-06 changed Geneograph and Family Tree substantially. The roadmap's size and churn table was measured at `4466536` and is stale; re-measure before reviewing those modules.
- [code-style.md](../../code-style.md) is now authoritative for implementation conventions and explicitly treats large files as tolerated legacy rather than defects. The roadmap's size signals remain triage aids, not violations.
- [AGENTS.md](../../../AGENTS.md) now states that direct `file://` opening is unsupported and the built `bin/` is served over HTTP(S). Review checks must not assume direct-file behavior.

## Limits

No browser, build or performance run was performed for this correction. The withdrawal is based on markup, selector specificity and token resolution. Visual focus sufficiency and contrast remain unmeasured, and module metrics were not refreshed.
