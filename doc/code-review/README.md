# Code review

Independent code-quality review for the GeneoGraph prototype: how reviews run, what they may claim, and the findings that fixing agents work from. This directory owns review process, ratings and findings. It does not own product requirements, implementation plans or test procedures.

- **Historical baseline:** [2026-12-03 standards review](reviews/2026-12-03-baseline.md), [corrected 2026-12-06](reviews/2026-12-06-correction.md) - 76/100. For the live finding counts and verification status, see the findings register.
- **Active findings:** [findings-register.md](findings-register.md).
- **Review roadmap:** [module review roadmap](roadmap.md) - risk-adjusted quick wins, staged improvements, per-owner coverage and localization migration.

## Owners and roles

| Role | Responsibility |
| --- | --- |
| Reviewer | Runs independent reviews, records ratings and evidence, verifies claimed fixes. Does not implement. |
| Fixing agent | Owns an authorized fix for a claimed finding, follows the repository workflow, supplies verification evidence. |
| Founder | Sets priority, accepts product decisions, approves protected operations and merges. |

The reviewer is independent: it judges the artifact, not the author or a previous review. It does not defend earlier findings and does not inflate scores to close a review.

## Scope

Reviewed: code quality and standards conformance for `src/`, `build/`, `scripts/`, `tests/`, and the documentation that governs them.

- correctness and regression safety of the changed flow
- architecture ownership, load order, global-scope discipline and [simplicity-first architecture](../code-style.md#simplicity-first-architecture): assess unnecessary mechanisms, opportunities for elimination/native APIs/reuse/consolidation/packages, and total complexity
- data integrity, project scoping, IDs and references
- performance boundaries from the read model and rendering rules
- formatting and conventions from [code style](../code-style.md), [AGENTS.md](../../AGENTS.md), `.editorconfig` and `.gitattributes`
- English/Russian localization, [project-content boundary](../code-style.md#css-and-localization), migration coverage and the accessibility contract
- test proportionality and documentation/OpenSpec synchronization

Not reviewed here: product scope, roadmap priority, visual design approval, and browser acceptance. Those stay with the founder and the owning documents. A review never authorizes a fix, a scope change, a merge or a CI change.

## Standards and enforcement

Review both actual conformance and how violations can be detected. The following are existing mechanisms, not proposed infrastructure:

| Standard | Current enforcement and limit |
| --- | --- |
| Dependency versions, artifact references and licenses | Lockfile and Rollup build checks; deployment runs install/build |
| Catalog startup and duplicate translations | Localization script runs at deployment; not proof of complete localized UI |
| Detached data integrity | Runtime validation and maintained domain regressions; not proof that every edit is atomic |
| Global identifiers and load order | Shell order, build checks for duplicate script references and selected domain checks; no dedicated general global-contract gate |
| JavaScript formatting and CSS ownership | EditorConfig and review; no general JS/CSS lint gate |
| Safe HTML rendering | Shared escaping/sanitization and relevant regressions; convention-based for ordinary template sinks |
| Regression suite | `npm test` runs every maintained Node check in separate processes (#702); not a deployment gate |
| OpenSpec and Markdown | Local CLI/optional lint and link review; not a deployment gate |

Check the current source, not historical counts alone. A violation of a required rule is different from a recommended pattern or tolerated legacy formatting. An `!important` declaration, large file or `innerHTML` sink is an investigation lead, not a defect without context. Review real ownership, rendered focus treatment (including wrapper selectors), escaping context and consumer behavior before claiming a violation. Record candidate checks as follow-up proposals, not implemented enforcement. CR-008 through CR-011 track existing standards gaps; do not close them merely because documentation improves.

For #309, prioritize demonstrated benefit, reach, effort, dependencies and regression risk; critical correctness/security/data-integrity defects override quick-win sequencing. Distinguish proven defects from hypotheses and keep-as-is recommendations. No mandatory finding based only on function/file length, sink counts, missing tests or duplicated text. Reviewers assess the audited owner's localization status (complete/partial/not applicable); implementation and Fink review belong to authorized fixing work, as tracked in the [roadmap](roadmap.md#localization-migration).

## Severity

| Severity | Definition |
| --- | --- |
| Major | Wrong behavior in a real state, ownership or data-integrity violation, accessibility or localization break in a shared flow, or a contract requirement without a testable scenario. Fix before the next release-facing build. |
| Minor | Duplication, unclear ownership, avoidable complexity, stale documentation, or a genuine but non-blocking standards gap. Fix in the owning change or a focused follow-up. |
| Nit | Preference inside the accepted standards. Never blocking. |

No Blocker is currently recorded. A Blocker would mean data loss, cross-project leakage, credential exposure, a broken build or supported HTTP(S) artifact, a hidden regression, or an unapproved protected-operation change.

## Scoring

Each dimension is scored 0-4 against the anchors, then weighted. The score is derived from the anchors, not adjusted to reach a verdict.

| Dimension | Weight | Anchor for 4 |
| --- | ---: | --- |
| Correctness and regression safety | 30 | Full state-space reasoning; adjacent flows preserved; edge cases handled without defensive noise |
| Data integrity and project scoping | 15 | IDs, references, evidence and project boundaries provably intact |
| Architecture, ownership and load order | 15 | Simplest complete solution at the real owner; justified complexity, direct flow, global scope and load order respected |
| Performance boundaries | 10 | Scoped reads, declared caches, no new collection scans; claims measured |
| Code standards and hygiene | 10 | Conventions, formatting, reuse, minimal diff, no dead code |
| Localization and accessibility | 10 | EN/RU and the accessibility contract complete for the new surface |
| Test proportionality | 5 | Meaningful regression protection where risk justifies it, nothing redundant |
| Documentation and OpenSpec sync | 5 | Owned docs and specs updated with verified truth; limits stated |

Anchors: **4** exemplary, only nits; **3** solid, minor issues, no behavioral risk; **2** acceptable with notable gaps; **1** materially deficient; **0** unsafe or incorrect.

Verdicts for a change: **85-100 Approve**, **70-84 Approve with comments**, **55-69 Request changes**, **0-54 Block**. Any Blocker forces Block. Unverified material behavior caps the verdict at Approve with comments.

Verdicts for a repository baseline: **85-100 Healthy**, **70-84 Healthy with remediation**, **55-69 Remediation required**, **0-54 At risk**. The baseline score describes the sampled state, not every workflow. Scores support comparison, not code-reduction quotas or optimization targets; historical scores remain unchanged.

Report confidence as High, Medium or Low. Low means consumers were not traced, applicable checks could not run, or intent is undocumented.

## Finding lifecycle

| Status | Meaning |
| --- | --- |
| open | Recorded, not claimed. |
| claimed | A fixing agent has taken it and stated the scope. |
| fixed-pending-verification | The fixer reports completion with evidence; the reviewer has not verified it. |
| verified | The reviewer confirmed the fix and its acceptance checks. Closed. |
| wontfix | Founder accepted the risk or declined the change. Reason required. |
| superseded | Replaced by another finding or removed by a later design. Link the replacement. |
| deferred | Valid but out of current scope; state the trigger for revisiting. |

IDs are permanent and never reused. A reopened finding keeps its ID and gains a new evidence line under "History".

## Fixing a finding

1. Read [AGENTS.md](../../AGENTS.md) sections 2, 3, 4 and 6, then the owning document for the area: [source map](../source-map.md), [design guide](../design-document.md), [project data contract](../project-data-contract.md), or the relevant OpenSpec capability.
2. Inspect current code and the existing changes before editing. Never revert unrelated work.
3. Claim the finding in the register: set `claimed`, add the agent name and date, keep the scope wording intact.
4. Fix the owning implementation with the simplest complete change under [code style](../code-style.md#simplicity-first-architecture); include the authorized localization migration slice where applicable. Do not bundle unrelated cleanup, refactors or formatting sweeps.
5. Run the acceptance checks listed on the finding, plus the checks the risk requires per AGENTS.md section 6.
6. Update the finding to `fixed-pending-verification` and record: what changed, files, commands run with results, and any check not run. Do not claim browser QA that did not happen.
7. Leave verification to the reviewer. Do not set `verified`.

Constraints: no CI, Pages, deployment, secret or workflow edits without separate founder approval; no new runtime dependency or permanent tooling without demonstrated need and approval; preserve supported HTTP(S) operation; preserve the Whiskerfield sample and the temporary status of the #446 stress fixture; update documentation and OpenSpec in the same change when behavior changes.

## Running a review

1. Resolve the target: named diff, commit range, branch, paths, or the next module in the [roadmap](roadmap.md). Record base and head.
2. Read the governing documents for the touched area, then trace producers, consumers and adjacent states.
3. Collect evidence with read-only checks: `node --check`, targeted domain suites, `node scripts/check-localization-catalog.cjs`, OpenSpec CLI validation, markdown link checks. Do not run `npm run build` unless the review requires the artifact; it writes `bin/`.
4. Record findings in the register and a dated report. Cite `path:line`, separate verified-by-reading from verified-by-running from hypothesis, and state what was not reviewed.
5. Update the index below and the review queue in the report.

Reports are immutable once dated. Corrections go in a new report that supersedes the old one; the register stays live.

## Index

| Date | Review | Scope | Score | Verdict |
| --- | --- | --- | ---: | --- |
| 2026-12-03 | [Standards baseline](reviews/2026-12-03-baseline.md) | Repository-wide static standards and documentation audit | 73/100 | Healthy with remediation |
| 2026-12-06 | [Baseline correction](reviews/2026-12-06-correction.md) | Re-verification after the renderer cutover and code-style guide; CR-001 withdrawn | 76/100 | Correction |
| 2026-12-09 | [Fix verification](reviews/2026-12-09-fix-verification.md) | 49 fixed-pending-verification findings at `464d00a` (#703); CR-059 to CR-061 recorded | - | 49 verified |

## Maintenance

- Add each review to the index and to the register's `Found in` field.
- Keep the register ordered by ID; keep findings short and link to the report for detail.
- Re-verify a finding's locations when nearby code changes; a stale line reference is a defect in the register.
- Update [documentation architecture](../documentation-architecture.md) when this directory's ownership changes.
