# Feature Proposal 1: Evidence-linked answers and freshness

## Problem statement
Developers cannot easily trust explanations without seeing exactly which version and source supports them. **[VALIDATE with Code0 users; not a confirmed product defect.]**

## Target users
New contributors, maintainers, code reviewers.

## Proposed solution
Inline file/line evidence with indexed-commit and working-tree freshness labels.

## User workflow
Ask question → receive answer → inspect citations → see freshness → verify source → proceed.

## Expected benefits
Faster verification, fewer wrong-file edits. Proposed outcomes require measurement.

## Technical considerations and dependencies
Symbol/reference index, local file navigation, commit hash and working-tree diff; handle missing/renamed files.

## MVP scope
- Integrate with existing Code0 repository context and VS Code UI.
- Make generated results reviewable and allow users to report incorrect results.
- Show explicit empty, error and unavailable-data states.

## Risks and mitigations
- **Risk:** inaccurate inference. **Mitigation:** show provenance and uncertainty.
- **Risk:** extra UI complexity. **Mitigation:** progressive disclosure and usability tests.
- **Risk:** privacy. **Mitigation:** use existing local-first data boundaries and minimal metadata.

## Success metrics
Task completion rate, time to verify an answer, user-reported trust, and incorrect-result rate. Baselines and targets must be established in a pilot.

## Priority
Candidate for discovery and prototyping; do not treat as a committed roadmap item.
