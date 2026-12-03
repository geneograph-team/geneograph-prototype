# Review template

Copy this file to `reviews/YYYY-MM-DD-<scope>.md`, fill every section, then add new findings to [findings-register.md](findings-register.md) and the index in [README.md](README.md). Replace placeholder text; delete sections that truly do not apply and say why.

# <Scope> review - YYYY-MM-DD

<One sentence describing what was reviewed and for what decision.>

| Field | Value |
| --- | --- |
| Date | YYYY-MM-DD |
| Reviewer | <agent> |
| Target | <base ref -> head ref, branch, paths, or "repository baseline"> |
| Scope | <changed files or areas> |
| Method | <reading, checks run, scans> |
| Score | **NN/100** |
| Verdict | <Approve / Approve with comments / Request changes / Block / baseline verdict> |
| Confidence | <High / Medium / Low> |

## Why this score

<Three to five sentences. Name the highest-risk finding and the strongest verified invariant. Do not restate every finding.>

## Scorecard

| Dimension | Weight | Score | Weighted | Note |
| --- | ---: | ---: | ---: | --- |
| Correctness and regression safety | 30 | | | |
| Data integrity and project scoping | 15 | | | |
| Architecture, ownership and load order | 15 | | | |
| Performance boundaries | 10 | | | |
| Code standards and hygiene | 10 | | | |
| Localization and accessibility | 10 | | | |
| Test proportionality | 5 | | | |
| Documentation and OpenSpec sync | 5 | | | |
| **Total** | **100** | | | |

## What was reviewed

- Files and areas:
- Adjacent consumers traced:
- Governing documents read:

## Checks performed

| Check | Command | Result |
| --- | --- | --- |
| | | |

State every check not run and why. Never mark an unperformed browser or visual check as passed.

## Verified invariants

<Behavior or structure that currently holds and must be preserved.>

## Findings

| ID | Severity | Summary |
| --- | --- | --- |

<For each finding, add the full entry to the register. Keep this table as the summary.>

## Opportunities

<Ranked improvements that are not defects, each with cost, expected gain, risk and suggested sequencing.>

## Limits

<Static vs runtime, sampled vs exhaustive, unverified areas, environment constraints.>

## Next review queue

<Ordered list of the highest-risk areas this review did not cover.>
