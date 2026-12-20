# Code0 Product Experience Report — Evidence-Based DevTrack Case Study

## Executive summary
The candidate used Code0 inside VS Code to plan and implement multiple DevTrack MERN development phases. This report draws from the supplied Code0 conversation export, including actual prompts, plans, approvals, task executions and test summaries. Code0's broader documented features (Graph, Functions, Git Tree and repository-aware chat) should not be confused with features individually tested in the export.

## Project selected for exploration
**DevTrack:** https://github.com/Sandipghadge123/DevTrack (private at time of review; must be made safely accessible before submission). The project contains React/Vite frontend, Express API, MongoDB/Mongoose, JWT authorization, workspaces, task management, analytics, Socket.IO, S3 integration and an AI Copilot. Its layered architecture makes it useful for testing navigation and change-impact assistance.

## Actual experience: what worked
1. **Read-only repository inventory:** Code0 used PowerShell inspection to list frontend/backend files without changing them.
2. **Human-in-the-loop plans:** Phase 1 backend, authentication, CRUD, frontend and analytics work produced plans for approval before execution.
3. **Scoped implementation:** Code0 reported changes to backend models/routes/controllers and frontend pages while preserving existing application structure.
4. **Permission prompts:** Code0 asked before installing `bcryptjs`, `jsonwebtoken`, React UI dependencies and Recharts.
5. **Transparent test reports:** Several summaries explicitly disclosed skipped MongoDB integration tests, even when lint/build passed.

## Actual friction observed in supplied transcript
| Observation | Evidence in chat export | User/developer consequence |
|---|---|---|
| Copilot CLI protocol mismatch | “protocol 3; CodeZero speaks protocol 4” | Initial agent initialization failed |
| GitHub credential authority error | `auth.getStatus` failure | Additional troubleshooting before work |
| Repository-context mismatch | Repeated “None of the repositories … are checked out here” after local inspection | Approved plan could not execute in some runs |
| Plan-to-execution handoff | Multiple approvals, `Run all`, blocked tasks and retries | Hard to know whether an approved change actually landed |
| Incomplete integration coverage | `TEST_MONGODB_URI` missing; test groups skipped | Passed unit checks did not prove database-backed behavior |
| Runtime prerequisites | Backend could not start without MongoDB/JWT configuration | Health/404 verification blocked |

These are **observed in this candidate's environment**, not claims about failure rates across Code0 users.

## Product capabilities not independently evaluated here
Graph visualization quality, function tracing accuracy, index freshness, performance on very large repositories, and team onboarding efficacy were not measured. Their inclusion in proposals represents a research hypothesis, not a verified missing feature.

## Developer research framing
**Primary user:** A developer entering an unfamiliar multi-layer repository. **Jobs to be done:** locate entry points, understand cross-layer dependencies, make safe edits, and know what was actually tested. The supplied transcript provides one longitudinal user case, **not** independent interviews or a representative usability sample. Proposed validation: 5 developers, unfamiliar repositories, scripted tasks and measures for successful task completion, verification accuracy and time to confidence.

## Recommendations
Prioritize a verified evidence/coverage panel, repository/CLI preflight and clearer plan-to-execution state. Detailed ideas and feasibility hypotheses are in [Improvement Opportunities](improvement-opportunities.md), three [proposals](proposal-1.md), [proposal 2](proposal-2.md), [proposal 3](proposal-3.md), and the [PRD](prd-context-confidence.md).

## Sources and limitations
- Candidate-supplied Code0 transcript (20 Dec 2026); actual prompt excerpts reproduced in [Usage Reflection](code0-usage-reflection.md).
- Product listing: https://marketplace.visualstudio.com/items?itemName=frigga.code0
- Official documentation: https://www.frigga.cloud/docs/code0
- No independently verified population metrics, user interviews or performance benchmark.
