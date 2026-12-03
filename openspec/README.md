# OpenSpec workflow

OpenSpec is the project's compact record of **current behavior** plus
**focused work in progress**, not a second issue tracker.

- `specs/<capability>/spec.md`: the canonical, up-to-date behavior that
  currently exists in the prototype (verify against code).
- `changes/<change-name>/`: only work still being planned or implemented.
  Keep proposal, design, checklist and delta specs proportional to the task.
- `changes/archive/YYYY-MM-DD-<change-name>/`: completed historical
  proposals, task records and delta specs, retained for traceability.
  Historical changes may describe superseded implementations; they are
  **not** authoritative current requirements.

## Canonical capabilities and validation

The current capabilities are grouped by stable ownership rather than one spec per issue. Use a short `## Purpose`, one `## Requirements`, meaningful `### Requirement: ...` headings with SHALL/MUST language, and at least one concrete `#### Scenario: ...` with WHEN/THEN per requirement. Scenarios describe expected behavior, not proof that a test ran. Preserve distinct accepted rules when merging; use links instead of duplicating data fields, code ownership and test procedures. Keep each requirement's normative summary concise (at most 500 characters); put testable operational details in appropriately scoped scenarios, preserving every accepted constraint and existing scenario.

When changing canonical specs, run both commands from the repository root with the installed OpenSpec CLI:

```sh
openspec --version
openspec validate --strict --specs
openspec validate --strict --changes
```

No active changes means there is no active delta to validate, not that the canonical specs passed. Report the actual CLI version, results and any warnings or unavailable checks; do not mechanically rewrite requirements just to silence warnings. Former capability names in historical artifacts remain historical references; correct broken relative paths to their intended existing targets without rewriting historical decisions. These commands are local checks, not currently enforced by the deployment workflow. See [documentation verification](../doc/documentation-architecture.md#documentation-verification) for optional Markdown checks.

### Consolidated capability map

| Former capabilities | Current owner |
| --- | --- |
| Places records, map, geocoding, Needs review, duplicates, localization | [Places](specs/places/spec.md) |
| Family Tree cards and zoom | [Family Tree](specs/family-tree/spec.md) |
| Interface theme and UI color system | [Interface theme and color system](specs/interface-theme/spec.md) |
| Albums, Archive previews, shared media previews | [Albums, Archive and shared media presentation](specs/media-previews/spec.md) |
| Existing-parent family selection, sibling parent selection, relative status defaults | [Relationship editing](specs/relationship-editing/spec.md) |
| Person search and shared search input | [Search and shared pickers](specs/person-search/spec.md) |
| Notes search/editor requirements formerly in person search | [Notes](specs/notes/spec.md) |

## Automatic closeout for future changes

Follow [AGENTS.md](../AGENTS.md#execution-continuity) for execution continuity
and verification order. Checklist items organize work; a pending check does
not interrupt independent implementation within the authorized assignment.

When an approved substantive change meets the completion rules below,
**perform closeout in the same work item/PR without requiring another user
request**:

1. Confirm acceptance criteria and record checks actually performed.
   Distinguish executable checks from unperformed manual browser QA. If a
   material acceptance criterion remains unresolved, keep the change active and
   do not proceed with final spec integration or archiving unless the founder
   explicitly accepts the deferral under `AGENTS.md`. Delegated or deferred
   manual QA remains marked not run until actual results are received. Continue
   independent authorized work rather than treating pending QA as a stop gate.
2. Update `specs/` with the verified final behavior. Integrate deltas,
   reconcile superseded rules and remove duplicative active requirements.
   Accepted deferral is not evidence of an unverified behavior; document the
   verification limit rather than promoting an unverified claim.
3. Complete the task checklist only for work done or explicitly accepted;
   document any waived checks honestly in the PR/review notes.
4. Archive the change using OpenSpec's archive operation if installed;
   otherwise move its files intact to a dated `changes/archive/` folder.
   Delete the original active paths. Ensure the archived change is not
   still returned as an active change.
5. Include the archived folder and updated baseline specs in the
   implementation PR. No changes to GitHub Actions, deployment pipelines
   or automatic merges are permitted without separate founder approval.

For tiny fixes, prefer no OpenSpec change folder at all. Never regenerate
a full historical change record merely to record a small typo.

## Historical backlog cleanup — 2026-11-18

At the founder's direction, all previously open checklists were treated
as administratively complete and dated archived. Checkboxes closed during
this maintenance pass **do not imply** unperformed native tests or browser
checks were executed. Earlier overlapping/superseded map, palette and
merge designs remain in the dated archive only; `specs/` reflects the
currently implemented approach. Reopen a new issue/change if fresh QA
identifies an actual defect.
