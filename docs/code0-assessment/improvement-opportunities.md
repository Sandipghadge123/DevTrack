# 10 Code0 Improvement Opportunities

**Research status:** Ideas combine one actual DevTrack Code0 transcript with broader developer-workflow hypotheses. They are **not claims that Code0 currently lacks these features**. The observed protocol/auth mismatch, repository checkout context errors, approval handoff and skipped integration checks provide concrete motivation. Confirm existing product behavior before implementing.

| # | Opportunity | Developer problem | Proposed improvement | Impact hypothesis | Effort estimate |
|---|---|---|---|---|---|
| 1 | Evidence-linked answers | Developers need to verify AI explanations | Attach navigable file/line citations and stale-source warnings | High | Medium |
| 2 | Change-impact preview | Cross-layer changes can break unseen consumers | Show dependent modules, routes and tests before edit | High | High |
| 3 | New-repo guided tour | New contributors lack a starting point | Generate editable architecture and workflow onboarding | High | Medium |
| 4 | Index freshness indicator | Developers may mistake old indexed code for current code | Display indexed commit and working-tree delta | High | Low |
| 5 | Verification checklist | Agent plans can omit tests | Require explicit test/acceptance checklist per task | High | Medium |
| 6 | Role-aware feature maps | Authorization flows are hard to follow | Trace auth middleware and role checks across routes | High | Medium |
| 7 | Graph focus mode | Large graphs become difficult to navigate | Filter to feature, layer and dependency depth | Medium | Medium |
| 8 | Confidence and unknowns | Users may overtrust inferred relationships | Label confirmed vs inferred edges with evidence | High | High |
| 9 | Session-to-PR handoff | Reasoning context is lost during review | Export plan, evidence, tests and change summary | Medium | Medium |
| 10 | Private local evaluation report | Teams need to assess usefulness without leaking code | Local-only task metrics and feedback export | Medium | Medium |

## Prioritization
Scoring is **illustrative**, not based on measured users. Use Impact 1–5, Confidence 1–5, Effort 1–5. Priority = (Impact × Confidence) / Effort. Validation required before product commitments.

| Rank | Opportunity | Impact | Confidence | Effort | Score |
|---|---|---:|---:|---:|---:|
| 1 | Index freshness indicator | 5 | 3 | 2 | 7.5 |
| 2 | Evidence-linked answers | 5 | 3 | 3 | 5.0 |
| 3 | Verification checklist | 4 | 3 | 3 | 4.0 |
| 4 | Guided repository tour | 4 | 3 | 3 | 4.0 |
| 5 | Graph focus mode | 3 | 3 | 3 | 3.0 |
| 6 | Role-aware feature maps | 4 | 2 | 3 | 2.7 |
| 7 | Change-impact preview | 5 | 3 | 5 | 3.0 |
| 8 | Confidence and unknowns | 5 | 2 | 5 | 2.0 |
| 9 | Session-to-PR handoff | 3 | 2 | 3 | 2.0 |
| 10 | Local evaluation report | 3 | 2 | 3 | 2.0 |

**Selection for detailed proposals:** Evidence-linked answers, Change-impact preview, and Guided repository tour. The PRD focuses on evidence-linked answers with freshness status, balancing user value and feasibility.

## Validation methods
- Five developer usability sessions on unfamiliar repositories.
- Compare task completion time and answer verification accuracy with/without proposed features.
- Record current Code0 capabilities before declaring any gap.
- Reprioritize after observing actual friction, not just intuition.

## Directly observed candidate-specific issues and mapping
- **Copilot protocol/authentication mismatch:** observed in initial repository inspection; motivates a preflight compatibility check (an additional opportunity beyond the ten above).
- **False “repository not checked out” state during approved task execution:** motivates workspace identity continuity and repair guidance (additional opportunity).
- **Skipped MongoDB integration checks despite successful unit/lint/build reports:** motivates opportunity 5, verification checklist, and proposal 1's evidence/coverage status.
- **Plan approval followed by execution blockers:** motivates opportunity 9, session-to-PR handoff, and explicit plan state.
These are observed friction in one candidate's transcript; proposed impact/effort scores are estimates, not measured outcomes.
