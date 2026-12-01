# AGENTS.md

Guidelines for AI agents working on the GeneoGraph prototype. Follow the common requirements and the workflow for your environment.

## 1. Project and authoritative references

GeneoGraph is a static genealogy research prototype in `src/`: HTML, CSS and vanilla JavaScript with no framework or backend. Third-party libraries are npm packages, and `npm run build` (Rollup) produces the self-contained `bin/` artifact. Project edits are mainly in memory; it is not a production application. Open `bin/index.html` directly or serve `bin/` as static files after a build; `src/` is the source tree, not a runnable page. Preserve direct `file://` compatibility of `bin/`.

Consult the relevant current sources before work:

- `README.md`: setup, deployment overview and license.
- `doc/documentation-architecture.md`: authoritative document ownership, status and maintenance rules.
- `doc/product-vision.md`: product purpose and long-term direction, **not** current prototype functionality.
- `src/index.html`: **authoritative stylesheet and script load order**.
- `doc/source-map.md`: source ownership and dependency edges.
- `doc/design-document.md`: prototype behavior, design and verification map; check claims against code.
- `doc/project-data-contract.md`: evolving canonical records; verify unfinished requirements against the active issue and code.
- `openspec/README.md`, `openspec/specs/` and `openspec/changes/`: verified current requirements and active proposals. Archived changes are historical.
- `doc/git-branching-model.md` and `doc/git-commit-style.md`: **authorized connected-GitHub PR workflow only**; local agent Git permissions are defined in section 2.

Read the related issue, PR and OpenSpec change before working on an existing task. Current implementation and approved product decisions take precedence over stale descriptions; surface contradictions instead of silently choosing an interpretation.

When adding, moving or revising documentation, follow `doc/documentation-architecture.md`; keep requirements in their authoritative home instead of duplicating them here.

## 2. Agent workflows and permissions

### Execution continuity

**Complete the entire authorized assignment in the current session.** A plan, subtask, checklist item, implementation stage or progress report is not a stopping point or approval gate. Continue automatically through all remaining in-scope implementation, verification and handoff work. The assignment may cover only part of an issue; do not expand it into unassigned stages or unrelated fixes. Review-only and discovery assignments do not authorize implementation.

Batch related source changes and regression checks as described in section 6. Do not hand off merely because one increment is working, a test has passed, or founder QA is pending. Continue independent authorized work when a dependent step is blocked. Pause the affected work only for a concrete technical or access blocker, an explicit approval gate, or a material undecided choice requiring founder direction (such as a change to approved behavior, canonical data, compatibility or architectural ownership). Routine implementation decisions within approved constraints do not require confirmation. All existing permission and protected-operation rules remain in force.

Finish the session when the authorized work is complete, no further safe authorized progress is possible, or an actual execution limit prevents continuation. If incomplete, preserve a coherent working increment where possible and report the exact blocker or limit, completed changes, remaining work and verification status. Partial completion is a fallback, not the default target. Pending founder acceptance can prevent closeout without preventing implementation.

### Local workspace agents

- Work only in the canonical checkout `E:\Geneograph\Concept\geneograph-prototype`. Confirm the working directory first; `C:\Users\Nick-PC\Documents\Geneograph` may be a separate workspace. Preserve all pre-existing files and edits.
- **Git inspection and fetch are allowed; version control decisions remain with the founder.** Use read-only commands such as `git --no-optional-locks status`, `git diff` (including staged changes), `git log`, `git show`, `git branch --list` and `git rev-parse` to understand existing work, investigate history and review the final changes. Avoid optional index writes and external diff helpers. Inspect existing changes before editing; never overwrite or revert unrelated user work.
- Fetch from an existing configured remote when relevant. Fetch may download objects and update remote-tracking refs and `FETCH_HEAD`, but must not change local branches, tags, the index or the working tree. Check that the configured fetch refspec is limited to remote-tracking refs; use `git fetch --no-prune --no-tags --no-recurse-submodules --no-auto-maintenance <remote>` (replace `<remote>` with the configured remote name). Do not add or reconfigure remotes, prune refs, or fetch into local branches. If safe fetch is unavailable, inspect the existing local history and report the limitation.
- **Do not perform other Git mutations:** no staging/unstaging, commits or amendments, branch/tag creation or deletion, checkout/switch, reset/restore, stash, clean, cherry-pick, merge, rebase, pull, push, worktree management, configuration changes or pull requests. Do not perform equivalent mutations through scripts, connected tools or APIs. Edit authorized source and documentation files normally, then leave changes unstaged and uncommitted; preserve any pre-existing staged changes. Only the founder manages local version control. Fetch is the sole exception to the no-Git-mutation rule above. Older general no-Git guidance is superseded by this policy; respect any explicit narrower restriction in the current assignment.
- When explicitly assigned a GitHub issue, local agents may use connected **Issues tools only for GitHub mutations** to update its description, checklist or progress. Read it first; preserve the agreed scope and decisions; mark tasks complete only after their applicable checks or explicit founder acceptance. Update progress at handoff or a meaningful scope/status change, not after every subtask. Unverified checks remain explicitly pending. Without specific authorization, do not close/reopen issues, change labels, assignees or milestones, create new issues or alter unrelated tasks. If issue access fails, provide an issue-ready summary.
- Default to founder-led manual browser QA; local agents run focused browser checks only when justified by section 6.

### Connected GitHub PR agents

- This workflow applies to agents explicitly assigned to implement through connected GitHub repository tools, rather than in the local checkout. A local agent must not bypass its permissions by switching to this workflow. Review/report requests do not authorize edits. Implement only on explicit instruction.
- Inspect the current pushed `default` and affected source before editing; unpushed local changes are not visible through GitHub. Search related issues and PRs.
- Create a focused `feature/<short-name>` or `fix/<short-name>` branch from `default`; never commit directly to `default`, force-push, overwrite unrelated changes or merge without explicit authorization.
- **Make one commit per logical change, never one per file.** Include
  implementation, tests, localization, documentation, and OpenSpec edits
  in the same commit when they serve one change. Use a batched Git tree,
  one commit, and one branch-ref update; do **not** use sequential GitHub
  Contents API writes as a per-file commit loop. Separate commits are for
  genuinely independent changes or review follow-ups, not individual
  files. Follow the Git guides' capitalized imperative header (at most
  72 characters, no conventional-commit prefix).
- Review the final changed-file list and diff, run appropriate available checks, and create a PR targeting `default`. Link the issue when applicable; explain root cause, scope, tests, limitations and manual QA. Leave it unmerged. Revise the existing PR branch when feasible.

### Issue scoping and token efficiency

Keep the issue body a compact, current implementation brief, not a transcript or a history of the investigation. Use these sections as applicable:

- **Goal / owner:** outcome, current status and recommended execution environment. Prefer planning/review agents for product discovery, scope, coordination and independent review; use connected GitHub PR agents for small isolated PRs and local workspace agents for broad source investigation, cross-module changes, complex implementation, debugging and technical verification. Assign permissions by workflow, not agent product or model name. Discovery and review do not authorize implementation.
- **Requirements:** approved behavior, essential decisions, invariants and known risks. Mark unresolved product/architecture decisions explicitly; do not silently settle them.
- **Scope / dependencies:** one owner per shared mechanism, related issues, prerequisites and non-goals. Avoid unnecessary serial dependencies and reopening accepted work.
- **Acceptance:** concrete, verifiable outcomes and proportionate regression coverage; distinguish agent checks from founder browser QA. Do not repeat generic engineering constraints from this file.
- **Implementation entry points:** concrete starting paths and useful symbols, anchors only. These are not an exhaustive file list or a prescribed implementation plan.
- **References:** link authoritative specs/contracts and specific historical evidence, rather than copying them into sibling issues.

Prefer a few thousand characters for a focused implementation issue; use more only for genuinely necessary requirements. Keep tracking umbrellas shorter than child tasks. Preserve important approved details even when they cannot fit this guideline. When compressing a long issue, preserve its prior scope/evidence in a linked reference comment or authoritative document before replacing the body. Clearly distinguish historical proposals from still-applicable approved requirements; keep current decisions, critical safeguards and unresolved questions visible in the body. Consult only relevant reference sections; do not indiscriminately ingest full issue histories, raw logs or unrelated specs. Never discard an approved requirement to meet a size target.

Keep substantive progress and decisions current in the issue body or one concise handoff; put detailed measurements and historical rationale in linked evidence. Do not append repetitive status narratives or duplicate common contracts across issues. For large assignments, organize work into coherent stages within the session; use a compact handoff at the end of the authorized assignment or when continuation is genuinely blocked (completed work, remaining decisions, next verification). A stage boundary alone does not require a handoff. Scope economy does not reduce required source investigation or verification.

## 3. Investigate before implementing

**Investigate comprehensively; implement proportionately.** Assess risk by affected behavior and records, not the patch's size.

1. Establish the intended end-to-end user outcome, actual behavior and root cause. A report or screenshot is evidence, not an exhaustive acceptance checklist.
2. Trace the affected flow across **producers, consumers, shared helpers, state owners, module views and CSS/load-order dependencies**. Do not assume a field is obsolete because its name resembles an old stored alias; it may be a valid temporary argument or return value.
3. Identify adjacent paths required for the same intent. For stateful actions consider initial, selected, staged, cancelled and applied states; missing and already-linked records; both directions where relevant; and consistency between previews, counts, actions and saved records.
4. Before editing, identify the applicable approved acceptance criteria, dependent workflows and proportionate regression checks. Clarify missing technical details within existing constraints without a separate planning handoff. Explain significant trade-offs and seek direction only for material undecided choices or explicit approval gates as defined in section 2.
5. Fix the owning implementation rather than masking a symptom. Reconcile superseded logic and CSS declarations. Reuse existing components; avoid duplicated rules, unnecessary guards, `!important` and override layers. Explain any exception required for documented compatibility.

**Token efficiency means avoiding redundant inspection, not necessary analysis.** Search targeted symbols and read bounded ranges first, expanding to other files and wider sections whenever dependencies or uncertainty require it. Do not infer full behavior from one snippet. Avoid reading large files end-to-end by default, but do so when necessary to establish correctness. Make the implementation focused; report unrelated cleanup separately.

## 4. Architecture and coding constraints

- `src/index.html` controls the CSS cascade and ordered classic deferred scripts. Scripts share global bindings: avoid duplicate top-level identifiers and load eager initialization after its dependencies. Preserve existing 4-space formatting of extracted JavaScript.
- `src/core/` owns state, rendering, config, icons and validation; `src/shared/` owns cross-view helpers and controls; `src/modules/` owns feature views; `src/seed/` owns Whiskerfield sample records; `src/localization/` owns EN/RU dictionaries and runtime. For specific owners and load dependencies, follow `doc/source-map.md`.
- Preserve stable project-scoped IDs, shared records, relationships, sources, notes and media links across People, Profile, Family Tree, Geneograph and other consumers. Distinguish canonical stored fields, derived UI/timeline values, board-local IDs and transient validation descriptors. Do not flatten multiple families, invent parentage, lose evidence links or cross project boundaries.
- `src/core/validation.js` contains seed checks and evolving detached project draft/record validation. Warning-only seed validation is not sufficient for untrusted imports. Review the active canonical-data issue before changing this contract.
- Geneograph boards reference shared project records but own their visual layout. `src/assets/boards/whiskerfield-tree-research.js` is a data-only `window.GENEO_SEED_BOARD_ASSETS.push(...)` script loaded before `src/seed/seed-boards.js`; preserve valid IDs, `file://` operation and editable `.ggboard`/PNG compatibility.
- Third-party browser libraries are loaded straight from the npm packages pinned in `package.json` (installed in `node_modules/`); `build/vendor-globals.js` imports them and `npm run build` bundles them into `bin/` with Rollup. Never reference `node_modules/` from `src/index.html` and never vendor or copy libraries into `src/`; the build rejects such tags. `src/` remains the authoritative source tree and `bin/` the generated, served artifact. Project-authored ELK wrappers live in `src/shared/elkjs/`. Places uses browser-only Geoapify → LocationIQ lookup and hosted MapLibre/OpenFreeMap maps. `src/browser-config.js` has empty defaults; deployment injects **public** browser tokens into `bin/`. Never commit credentials. Retain local Places lists and manual coordinate entry without hosted maps.
- JavaScript uses Allman braces, single quotes and semicolons; reuse `src/core/icons.js`. Follow `.editorconfig` and `.gitattributes` for UTF-8, line endings, final newline and indentation; leave binary assets unchanged. `src/index.html` has existing 2-space indentation despite the 4-space configured default.
- Avoid new runtime dependencies, permanent tooling, test frameworks or fixtures without demonstrated ongoing need and authorization. Keep reusable regression tests under tracked `tests/<domain>/`, disposable investigation scripts and logs under ignored `tests/temp/`, and pipeline-critical tools under `scripts/`. Generate minimal synthetic test records in code; do not commit private genealogy, portraits, traces or temporary datasets. See [test layout and execution](tests/README.md).

### Performance requirements

For new and affected workflows, use project-scoped read boundaries. Declare cache inputs and disposal, keep list queries separate from visible detail, and use targeted lookups for existence, counts and single-record views. Avoid whole-collection scans per row. Verify build/scan/display counts and compare cold and warm browser measurements before agreeing a numeric budget. Migrate legacy paths in their scoped work. Exceptions require documented justification and founder approval. Preserve direct file opening unless the founder explicitly approves a specific compatibility loss and its rationale, impact and alternatives. See the [runtime design](doc/design-document.md#project-read-model-and-performance), [canonical data contract](doc/project-data-contract.md#project-scoped-derived-data), and [test protocol](tests/README.md#performance-verification).

## 5. Product, design and accessibility

- **GeneoGraph** is the product; **Geneograph** is the visual board. Do not describe prototype-only, disabled or simulated features as shipped. Project persistence, GEDCOM import and Publish are not complete production workflows.
- Preserve the Whiskerfield sample project (including Silver Whiskerfield, Luna Purrington and their research materials); it is fictional, not historical evidence.
- **TEMPORARY INTERNAL TEST DATA:** the 6,481-person GEDCOM-based Family Tree Stress Test project (#446, replacing #381) is for developer QA only, not user-facing sample content. Follow `doc/family-tree-stress-test.md`; its code, metadata and references **must be removed before open user testing**. Do not treat disabling its UI card as removal.
- Localize new visible strings, tooltips, empty states, errors, feedback and accessible names in **English and Russian**. Never derive canonical fields from localized labels. After localization changes, run `node scripts/check-localization-catalog.cjs`.
- Use the approved GeneoGraph v3 Neutral Light and Neutral Charcoal Dark palette. Heritage Green signals primary actions/focus; category accents are not errors or warnings. Do not add UI colors without approval, use glass/glow effects or introduce generic startup visuals.
- `src/core/palette/geneograph-v3.css` owns UI colors; `src/core/foundation.css` owns aliases/reset; `src/shared/controls.css` owns reusable controls. Put layout in the owning shared/feature stylesheet. Reconcile the existing rule rather than stacking CSS overrides. Geneograph custom board colors are independent of UI colors; test inherited versus explicitly authored colors when affected.
- Reuse established inspectors, dialogs and controls. Maintain semantic headings/landmarks, keyboard operation, visible focus, labels, `aria-live` feedback, contrast, reduced motion and touch access. Essential actions must not rely on hover alone.

## 6. Verification and completion

Verification depth follows regression impact, **not lines changed**:

- **Low:** isolated documentation, copy or non-interactive style: review exact edits, formatting and applicable static checks.
- **Medium:** interactions, shared controls, state changes and styles: cover affected states and related entry points with targeted checks; delegate ordinary interactive/visual browser QA to the founder.
- **High:** shared records, relationship changes, imports/exports, cross-module behavior or recovery: check invariants, invalid/cancel/repeat cases and downstream consumers with targeted regression tests and appropriate real-browser evidence, even for a tiny patch. Founder-led QA is preferred where it can establish that evidence; delegation does not remove material acceptance criteria.

**Permanent regression tests must earn their maintenance cost.** Protect stable, approved behavior, especially data integrity, transactions, import/export, algorithms and geometry, shared lifecycle, cancellation and structural performance invariants. Add or extend a deterministic test when a significant regression risk is not already covered; prefer existing domain suites. Do not require a new test per issue, a coverage percentage or a target script count. For ordinary UI exploration, copy and visual styling, targeted static checks and founder browser QA may suffice according to the risk above. Keep exploratory instrumentation and one-off benchmarks disposable.

Assert observable outcomes or stable contracts, not incidental helper names, exact markup or CSS tokens unless those details are themselves approved invariants. Use small synthetic fixtures and simple domain-local helpers for genuinely duplicated setup; preserve independent execution, scenario-specific state and failure detection. Do not introduce a testing framework or generalized mock infrastructure without demonstrated need and approval. Review redundant, obsolete or brittle checks when touching their domain; document surviving coverage before consolidation and obtain founder approval before removing unique material coverage. See [test selection and maintenance](tests/README.md#test-selection-and-maintenance).

Relevant interactive checks include EN/RU, light/dark, desktop/mobile, keyboard/focus, selection/modal states, feedback and the browser console. Data changes must preserve identity, relationships, source links and project scope. Syntax checks or isolated mocks alone do not prove that the user workflow works.

**Implementation and verification sequence:** Investigate the affected flow, implement the full authorized scope in coherent changes, then run relevant regression tests, syntax/static checks and source verification together. Run intermediate checks when required to establish a baseline, reproduce a defect, verify a prerequisite, protect data or correctness, or satisfy an explicit assignment requirement. Do not repeat suites after each subtask by default. Run the full maintained suite for broad cross-module changes, regression-suite maintenance and integrated closeout; use targeted checks for narrowly scoped changes. Fix relevant failures and rerun affected checks before handoff; distinguish pre-existing or unrelated failures rather than expanding scope. Batching changes does not waive any material verification requirement.

**Founder-led browser QA is the default to conserve agent tokens.** After implementation and agent-side verification, provide a compact browser checklist for the founder: exact build/environment, setup or sample workload, essential steps, expected outcomes and requested Diagnostics or screenshots if needed. Delegate visual parity, layout/interaction, ordinary navigation, language/theme/responsive/keyboard and direct-file checks where practical. Reuse founder recordings and accepted evidence for unchanged behavior; avoid repeated full browser matrices or indiscriminate screenshots.

Agents may run a minimal targeted browser test without separate approval when technical evidence cannot reasonably be obtained from deterministic tests or founder QA (for example, debugging a reproduced defect, actual worker execution, native input/paint profiling, outgoing analytics payloads, or a critical failure/rollback path). Explain the reason and limit the run to the necessary scenario; seek founder direction before broad browser campaigns or repeated profiling. An explicit founder request for browser QA takes precedence within the assigned scope. Do not launch a browser for documentation-only changes. Do not skip security, data-integrity, compatibility or performance evidence merely to save tokens.

For necessary local browser work, build first and reuse `http://127.0.0.1:8000/bin/index.html`; otherwise use a temporary local static server without dependencies or tracked files. If the available browser cannot open `file://`, delegate native direct-file checks. Do not weaken browser security. Hosted maps/geocoding may require permitted referrer/network testing.

Keep implementation status, agent-executed checks, founder-reported results and pending/unperformed checks distinct. Pending founder QA is a verification or closeout dependency, not a reason to interrupt independent implementation. Never mark delegated QA as passed before receiving the result, and do not close/archive a change with unresolved material acceptance criteria unless the founder explicitly accepts the deferral under the applicable completion rules. No repeated browser run solely to produce more evidence of unchanged behavior.

Before handoff, review edited files for unrelated changes, temporary artifacts and whitespace; local agents use permitted Git inspection and preserve existing staged and unstaged user changes, while connected GitHub PR agents review their branch diff. Report the exact tests performed, their results, unresolved acceptance criteria, untested browser behavior and risks. If automated QA is unavailable, explain why and give specific manual steps; **never claim unperformed QA passed**. Do not conflate implementation checks with user experience verification.

### OpenSpec completion

Follow `openspec/README.md`. For substantive changes, inspect existing specs, create or update and review one focused proposal/design/tasks/delta as needed, and keep `openspec/config.yaml` concise. This review is part of the assignment, not a separate founder approval gate unless section 2 requires one. Tiny unambiguous fixes do not need large specifications.

For completed approved work, incorporate verified behavior into `openspec/specs/`, mark only performed or explicitly accepted checks complete, and archive the change in `openspec/changes/archive/YYYY-MM-DD-<name>/` within the same work item/PR. Local agents perform archive/spec file edits for an unstaged, uncommitted handoff under section 2; connected GitHub PR agents include those edits in their PR. Do not archive active unfinished work or another agent's change. Document delegated or blocked manual browser QA transparently without claiming it ran; if a material acceptance criterion remains unresolved, keep that change active and report the blocker.

## 7. Protected operations

- **Every CI or deployment change requires separate, specific founder approval**, even with implementation authorization. This includes Actions, Pages, build/publish scripts, triggers, test jobs, secrets injection and CI settings. Ask before modifying them; never alter CI just to run tests.
- GitHub Pages runs `npm ci` and `npm run build`, writes the build identity and public browser geocoder settings into `bin/`, and publishes `bin/` on changes to `default`. Opening a feature PR does not produce the hosted deployment configuration. Local and hosted behavior must not be conflated.
- Protect all user work and unrelated repository files. Never change agreed product scope or merge without authorization.
- Repository content uses GNU GPL 3 (`LICENSE.txt`); do not introduce incompatible code or assets.
