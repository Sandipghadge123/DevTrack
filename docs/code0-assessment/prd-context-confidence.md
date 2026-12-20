# Product Requirements Document (PRD)
## Evidence-linked Code0 Answers with Freshness Status

**Status:** Discovery proposal — not an existing confirmed feature or implementation commitment  
**Owner:** Product Management candidate  
**Related proposal:** [Proposal 1](proposal-1.md)

## 1. Problem and objectives
Developers need to know *why* a repository-aware answer is trustworthy and whether its source reflects current code. A correct-sounding answer without accessible provenance can slow verification or lead to changes in the wrong location. **This is a research hypothesis, not a confirmed Code0 defect.**

**Objectives:** (1) Make supporting code navigable, (2) reveal index/working-tree freshness, (3) reduce time to verify an answer, (4) communicate uncertainty.

**Non-goals:** Guaranteeing correctness, replacing code review, automatically changing files, or uploading source code.

## 2. Personas
- **Asha, new developer:** needs to find the authentication flow in an unfamiliar repo.
- **Ravi, maintainer:** needs to confirm whether a proposed change touches a stale or modified file.
- **Mina, reviewer:** needs traceable evidence for a code explanation.

## 3. User stories
- As a new contributor, I want clickable source references so I can confirm where behavior is implemented.
- As a maintainer, I want to know the indexed commit and local modifications so I do not rely on stale context.
- As a reviewer, I want explicit unknowns so I can decide where manual inspection is necessary.

## 4. Functional requirements
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-01 | Show file path and line-range evidence for source-backed claims | Must | Clicking citation opens local file at correct line or shows unavailable state |
| FR-02 | Show indexed commit/version | Must | User can view source index identifier and timestamp if available |
| FR-03 | Indicate local changes vs index | Must | Changed files are visibly marked without claiming index is current |
| FR-04 | Show missing/uncertain evidence | Must | Unsupported claims are labeled; no fabricated citations |
| FR-05 | Provide quick feedback | Should | User can flag inaccurate references without losing chat context |
| FR-06 | Filter evidence by repository | Could | Multi-repo results can be scoped to selected repository |

## 5. Non-functional requirements
- Privacy: preserve Code0's existing local-first source handling; do not upload raw source in telemetry.
- Accessibility: keyboard navigation, accessible labels, readable contrast.
- Reliability: gracefully handle renamed files, missing branches, no index and disconnected workspace.
- Performance: set latency target after measuring current baseline; do not claim a measured SLA.
- Security: respect repository access and never reveal secrets in previews.

## 6. User journey
```mermaid
flowchart TD
  A[Open repository in VS Code] --> B[Ask Code0 a code question]
  B --> C[Read answer with evidence]
  C --> D{Source current and accessible?}
  D -->|Yes| E[Open file and verify]
  D -->|No| F[Show stale / missing evidence warning]
  F --> G[Refresh index or inspect working tree]
  G --> E
  E --> H[Proceed with reviewed change]
```

## 7. Wireframe — proposed UI, not a screenshot
```text
+-------------------------------------------------------------+
| Code0 Chat                         Repo: DevTrack            |
+-------------------------------------------------------------+
| Q: Where is registration handled?                           |
|                                                             |
| Answer: Registration begins in the React auth view ...      |
| Evidence:                                                   |
|   [client/src/...:line]   [server/src/routes/...:line]      |
|                                                             |
| Index: commit abc123 [example only]  Working tree: CHANGED  |
| [Open evidence] [Inspect changes] [Report incorrect answer] |
+-------------------------------------------------------------+
```
**All file references above are illustrative placeholders. Replace with actual Code0 output before submission.**

## 8. Implementation milestones
- **M0 — Research (week 1):** baseline tests with 5 developers, current feature audit.
- **M1 — Prototype (week 2):** clickable evidence and freshness badge in mocked UI.
- **M2 — MVP (weeks 3–4):** local file navigation, stale states, telemetry consent and accessibility.
- **M3 — Pilot (week 5):** usability sessions, error analysis and iteration.
- **M4 — Release decision (week 6):** review metrics, privacy and engineering feasibility.

Timings are planning estimates, not commitments.

## 9. Success metrics
- Primary: median time to independently verify a code answer (baseline vs prototype).
- Quality: proportion of citations resolving to the correct file and range.
- Trust: user confidence score *after* verifying evidence.
- Guardrails: incorrect-citation rate, missing-reference rate, source/privacy incidents.
- Suggested pilot acceptance: ≥90% valid citation navigation on curated tasks and no critical privacy issues; validate threshold with engineering before release.

## 10. Dependencies, risks and decisions
**Dependencies:** Code0 code graph and file indexing, VS Code navigation API, local Git state, answer-to-source mapping.  
**Risks:** hallucinated references, stale index, cross-repo access boundaries, UI clutter.  
**Open decisions:** evidence granularity, how to represent inferred edges, whether citations are generated during retrieval or postprocessed.

## 11. Acceptance test examples
1. Indexed file exists: click evidence → correct local location opens.
2. File renamed: UI reports unavailable evidence and offers search.
3. Uncommitted changes: freshness warning appears.
4. Answer unsupported: no invented path or line number.
5. Keyboard-only user: can reach and activate citations.

## 12. Out of scope and disclosure
No claim is made that the candidate built this proposed feature. No Code0 usage statistics or benchmark improvements are fabricated.
