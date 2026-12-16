# AGENTS.md

Guidelines for AI agents working on the GeneoGraph prototype. Apply the common rules and permissions for your assigned environment.

## 1. Project and authoritative references

GeneoGraph is a static HTML/CSS/vanilla JavaScript genealogy prototype; edits are mainly in browser memory, not a durable database. Run `npm ci`, `npm run build`, then `npm run serve:bin` and open `http://127.0.0.1:8000/`. Serve `bin/` over HTTP(S); `src/` is not runnable and direct `file://` opening is unsupported. See [build and release](doc/build-and-release.md#run-locally).

Read this file first, then the related issue, PR, active OpenSpec change and relevant sections below. Current source and approved product decisions take precedence over stale descriptions; report discrepancies rather than choosing silently.

| Task | Additional reading |
| --- | --- |
| Product discovery | [Product vision](doc/product-vision.md) (not current functionality); [design guide](doc/design-document.md) |
| Code investigation or implementation | [Source map](doc/source-map.md); [code style](doc/code-style.md); `src/index.html` for script/CSS order |
| UX, styling and accessibility | [Design guide](doc/design-document.md); [palette](src/core/palette/README.md); [code style](doc/code-style.md#css-and-localization) |
| Records, relationships, import/export, Sync | [Data contract](doc/project-data-contract.md); relevant [capability specs](openspec/specs/) |
| Rendering and performance | [Read-model design](doc/design-document.md#project-read-model-and-performance); [source map](doc/source-map.md); [performance verification](tests/README.md#performance-verification) |
| Tests and browser QA | [Test protocol](tests/README.md), applicable domain checks |
| Documentation or requirements | [Documentation architecture](doc/documentation-architecture.md); [OpenSpec workflow](openspec/README.md) |
| Independent review | [Review charter and findings](doc/code-review/README.md) |
| Connected GitHub PR | [Branching](doc/git-branching-model.md); [commit style](doc/git-commit-style.md) |

Use canonical specs for verified behavior, active changes for proposed deltas, and archives only as history. Read owning source before asserting behavior. Retrieve targeted sections, not every document; expand as correctness requires. Follow documentation ownership rather than duplicating requirements.

## 2. Agent workflows and permissions

### Execution continuity

**Complete the entire authorized assignment in the current session.** A plan, subtask, checklist item, passing check or progress report is not an approval gate. Do not expand into unassigned stages or unrelated fixes; discovery and review do not authorize implementation.

Batch changes and verification (section 6). Continue independent authorized work even when a dependent step or founder QA is pending. Pause only the affected work for a concrete blocker, explicit approval gate or material undecided choice (approved behavior, canonical data, compatibility or ownership). Routine decisions within approved constraints need no confirmation.

Finish when authorized work is complete or no further safe progress is possible. If blocked or limited, preserve a coherent increment and report completed work, exact blocker, remaining work and verification. Pending founder acceptance can prevent closeout, not independent implementation.

### Local workspace agents

- Work only in `E:\Geneograph\Concept\geneograph-prototype`; confirm the directory first. `C:\Users\Nick-PC\Documents\Geneograph` may be a separate workspace. Preserve all pre-existing files, staged and unstaged edits.
- **Local commits only, on `default`.** Commit authorized work on `default` unless the founder explicitly names another branch; if the checkout is on a different branch, report it instead of switching. Make **one commit per logical change** (code, tests, localization, docs and specs together), following [commit style](doc/git-commit-style.md). Stage only that change's files; never include unrelated or pre-existing edits. Keep all work on that one branch. Read-only Git inspection is allowed: `git --no-optional-locks status`, `git diff` (including staged), `git log`, `git show`, `git branch --list`, `git rev-parse`. Avoid optional index writes/external diff helpers. Inspect before editing.
- Fetch from an existing configured remote only when its fetch refspec is limited to remote-tracking refs: `git fetch --no-prune --no-tags --no-recurse-submodules --no-auto-maintenance <remote>`. Fetch may update remote-tracking refs and FETCH_HEAD, not local branches, tags, index or working tree. Never add/reconfigure remotes, prune or fetch into local branches. If unsafe/unavailable, inspect existing history and report the limit.
- **No other Git mutations:** amends, branch/tag creation/deletion, checkout/switch, reset/restore, stash, clean, cherry-pick, merge, rebase, pull, push, worktree/configuration changes or PRs. Never push. Do not bypass via APIs, scripts or connected tools. Staging for the logical commit and fetch are the only exceptions; obey narrower assignment restrictions.
- For explicitly assigned issues, connected Issues tools may update the issue description, checklist or progress only. Read it first, preserve scope/decisions, mark only checked or explicitly accepted tasks complete; pending checks stay pending. Update at meaningful status change or handoff. No closing/reopening, label/assignee/milestone changes, new issues or unrelated edits without specific authorization. If access fails, provide an issue-ready summary.

### Connected GitHub PR agents

- These are cloud agents, such as ChatGPT, working through the connected repository. Only explicit connected-repository implementation assignments authorize this workflow. A local agent must not switch to bypass permissions. Review/report requests authorize no edits. Inspect pushed `default`, affected source, related issues/PRs; unpushed local work is invisible.
- Create a focused `feature/<short-name>` or `fix/<short-name>` branch from `default`. Never commit directly to `default`, force-push, overwrite unrelated work or merge without explicit authorization.
- **One commit per logical change, never per file.** Include code, tests, localization, docs and specs together using a batched Git tree, one commit and one branch-ref update; never a per-file Contents API commit loop. Split only genuinely independent changes or review follow-ups. Capitalized imperative header, maximum 72 characters, no conventional-commit prefix.
- Review final diff/files, run available relevant checks and open a PR against `default`. Link the issue as applicable; state root cause, scope, tests, limitations and manual QA. Leave unmerged; revise the existing PR branch when feasible.

### Issue scoping and token efficiency

Keep issues compact current implementation briefs, not transcripts. Prefer a few thousand characters when sufficient. Include goal/owner, approved requirements and unresolved decisions, scope/dependencies/non-goals, testable acceptance, source entry points and authoritative references. Use one owner per shared mechanism; avoid unnecessary serial dependencies, reopening accepted work or repeating generic rules.

Assign permissions by workflow, not model name: planning/review agents for discovery and coordination, connected PR agents for small isolated changes, local agents for broad investigation, cross-module implementation, debugging and technical verification. Discovery is not implementation permission.

Keep umbrellas shorter than child tasks. Preserve approved requirements regardless of size; before compressing an issue, preserve prior scope/evidence in a linked comment or authoritative document. Separate historical proposals from applicable requirements. Link detailed measurements/rationale rather than repeating them. Keep progress current in the issue or one concise handoff at meaningful status change, completion or a genuine blocker, not every subtask. Scope economy never waives investigation or verification.

## 3. Investigate before implementing

**Investigate comprehensively; implement proportionately.** Assess risk by affected behavior and records, not patch size.

1. Establish intended end-to-end outcome, actual behavior and root cause. Screenshots/reports are evidence, not exhaustive acceptance criteria.
2. Trace producers, consumers, shared helpers, state owners, views, CSS and load dependencies. A name resembling a retired stored field may still be a valid transient argument/result.
3. Check adjacent paths and relevant initial, selected, staged, cancelled/applied, missing/already-linked states and both directions; keep previews, counts, actions and saved records consistent.
4. Identify approved acceptance criteria, dependent flows and proportionate checks before editing. Explain significant trade-offs; seek direction only for material undecided choices or explicit gates.
5. Fix the owner, not symptoms. Reuse shared components, reconcile superseded logic and selectors; avoid duplicate rules, unnecessary guards, `!important` and override layers. Explain compatibility exceptions.

Search targeted symbols and bounded ranges first, expanding for dependencies and uncertainty. Do not infer full behavior from one snippet or read unrelated histories, raw logs and large files indiscriminately. Report unrelated cleanup separately.

## 4. Architecture and coding constraints

- Apply the [simplicity-first architecture principles](doc/code-style.md#simplicity-first-architecture) (KISS, YAGNI and pragmatic reuse) to every investigation, design and implementation. Justify added complexity against simpler alternatives; do not weaken approved contracts to simplify code.
- Follow [code style](doc/code-style.md) and [source ownership](doc/source-map.md). `src/index.html` is the authoritative CSS/script order; classic scripts share globals. No duplicate top-level identifiers or eager initialization before dependencies.
- Preserve canonical project-scoped IDs, evidence, relationships and links. Distinguish stored fields, derived values, board-local IDs and transient descriptors. Never infer parentage, flatten distinct families or cross project boundaries. Follow the [data contract](doc/project-data-contract.md); review active canonical-data issues before changing it. Detached validation, not warning-only seed checks, is required for untrusted imports.
- **No backward compatibility for internal data shapes.** The only records that exist are the sample records, so when a record, state or saved-filter shape changes, update the sample data and callers directly. Never add compatibility, migration or fallback code that reads an older internal shape. External formats this rule does not cover (GEDCOM, `.ggboard`, PNG) keep their own contracts.
- Boards reference project records and own visual layout. Preserve valid IDs, editable `.ggboard` and PNG compatibility, and the data-only Whiskerfield board asset before its seed adapter.
- Use pinned npm dependencies and the existing Rollup build. Never reference `node_modules/` from the shell or vendor libraries into `src/`. Never commit credentials; retain manual place creation and lists without hosted maps.
- Follow existing formatting, icons, semantic tokens and shared component patterns. Avoid new dependencies, permanent tooling, test frameworks or fixtures without demonstrated need and founder authorization. Keep disposable work in ignored `tests/temp/`; never commit private genealogy, portraits, traces or temporary datasets.

### Performance requirements

Use project-scoped read boundaries in new and affected workflows; declare cache inputs and disposal, separate list queries from visible detail, use targeted lookups and avoid whole-collection scans per row. Verify structural counts and matched cold/warm browser measurements before agreeing numeric budgets. Migrate legacy paths in scope; exceptions require documented justification and founder approval. See [read-model design](doc/design-document.md#project-read-model-and-performance), [data contract](doc/project-data-contract.md#project-scoped-derived-data) and [performance protocol](tests/README.md#performance-verification).

## 5. Product, design and accessibility

- **GeneoGraph** is the product; **Geneograph** the visual board. Do not present prototype-only, disabled or simulated capabilities as shipped production workflows. Persistence, GEDCOM import and Publish are not complete production workflows.
- Preserve the fictional Whiskerfield sample, including Silver Whiskerfield, Luna Purrington and their research materials.
- **TEMPORARY INTERNAL TEST DATA:** 6,481-person GEDCOM Family Tree stress fixture (#446, replacing #381) is developer QA only. Follow [removal guide](doc/family-tree-stress-test.md); remove its code, metadata and references before open user testing, not just its UI card.
- Follow the [localization and project-content boundary](doc/code-style.md#css-and-localization) for English/Russian UI and authored data. The i18next migration (#309, #555) is complete; use semantic keys and shared provenance/display owners in new and changed UI, and never use English UI wording as an identifier (compare and store keys or codes; turn them into words only when rendering). Run the applicable catalog and literal-key checks.
- Use approved v3 Neutral Light and Neutral Charcoal Dark palette; Heritage Green signals primary actions/focus, category accents are not warnings. No unapproved UI colors, glass/glow or generic startup visuals. Follow [CSS ownership](doc/code-style.md#css-and-localization); board-authored colors are independent; check inherited/explicit colors separately. Use only the shared viewport breakpoints described there.
- Reuse established inspectors, dialogs and controls. Maintain semantic headings/landmarks, keyboard operation, visible focus, labels, `aria-live`, contrast, reduced motion and touch access; essential actions cannot depend on hover.

## 6. Verification and completion

Verification follows regression impact, **not lines changed**. Follow the [test selection and maintenance](tests/README.md#test-selection-and-maintenance) and [agent verification protocol](tests/README.md#agent-verification-protocol).

- **Low:** isolated docs/copy/noninteractive style: exact edits, formatting and applicable static checks.
- **Medium:** interactions, state, shared controls/styles: cover affected states and related entry points; founder-led visual/interactive QA.
- **High:** records, relationships, imports/exports, cross-module behavior or recovery: verify invariants, invalid/cancel/repeat cases, consumers and required browser evidence even for a small patch.

Investigate, implement the authorized scope, then batch relevant checks; run intermediate checks when necessary for baseline, reproduction, prerequisites, safety or explicit requirements. Full maintained suite for broad cross-module changes, suite maintenance and integrated closeout; targeted checks for narrow changes. Fix relevant failures and rerun affected checks. Tests protect stable behavior, not incidental implementation; no permanent test per issue, coverage quota or new framework. Founder approval is required to remove unique material coverage.

Founder-led browser QA is the default. Provide compact checklist with exact build/environment, setup, steps, expected outcomes and required Diagnostics/screenshots. Agents may run minimal targeted browser tests when necessary evidence cannot reasonably come from deterministic tests or founder QA; explain why, limit scope, and seek approval for broad campaigns or repeated profiling. Explicit founder QA assignments take precedence. No browser for docs-only changes.

Never skip material correctness, security, accessibility, compatibility or performance evidence to save tokens. Distinguish implementation, agent checks, founder results and unperformed checks; do not claim unrun QA passed. Review final diff/edited files, temporary artifacts and whitespace. Report commands/results, untested behavior and risks; give manual steps if automation is unavailable.

### OpenSpec completion

Follow [OpenSpec](openspec/README.md). For substantive changes, inspect current specs and maintain a focused active proposal/design/tasks/delta as needed; tiny unambiguous fixes need no large spec. This is not a separate approval gate. Keep config concise.

Integrate verified behavior, complete only performed or explicitly accepted checks, and archive completed changes in the same work item/PR. Do not archive another agent's work or unresolved material acceptance criteria unless the founder explicitly accepts the deferral. Pending QA remains unperformed; continue independent authorized work. Local agents include them in the local logical commit; connected agents in the PR's logical commit.

## 7. Protected operations

- **Every CI or deployment change requires separate, specific founder approval**, even with implementation authorization. This includes Actions, Pages, build/publish scripts, triggers, test jobs, secrets injection and CI settings. Ask before modifying them; never alter CI just to run tests.
- GitHub Pages runs `npm ci` and `npm run build`, writes the build identity and public browser geocoder settings into `bin/`, and publishes `bin/` on changes to `default`. Opening a feature PR does not produce the hosted deployment configuration. Local and hosted behavior must not be conflated.
- Protect all user work and unrelated repository files. Never change agreed product scope or merge without authorization.
- Repository content is proprietary, all rights reserved (`LICENSE.txt`); it is not open source. Do not add code or assets whose license would require releasing this repository's source (for example GPL or AGPL code), and keep the notices that included third-party material requires.
