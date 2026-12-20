# Feature Proposal 2: Cross-layer change-impact preview

## Problem statement
A small frontend change may affect backend routes, authentication, events and tests. **[VALIDATE with Code0 users; not a confirmed product defect.]**

## Target users
Full-stack developers, tech leads.

## Proposed solution
Before editing, show a bounded dependency graph, impacted routes, likely tests and uncertain edges.

## User workflow
Select symbol/change request → generate impacted paths → filter by confidence → approve scope → run tests.

## Expected benefits
Reduced regressions and clearer review scope. Proposed outcomes require measurement.

## Technical considerations and dependencies
Graph traversal, HTTP-edge inference, test mapping; manage false positives and stale graph.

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
