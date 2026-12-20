# Code0 Usage Reflection — Actual DevTrack Session Evidence

**Source:** Candidate-supplied Code0 chat export (`Pasted text(20261220-070240).txt`), reviewed 20 December 2026. This is a retrospective transcript analysis, not a new Code0 run. Code0-reported tests are distinguished from independent verification. The original export is available to the candidate; no private credentials are reproduced here.

## Example 1 — Repository inspection and initial friction
**Intent:** Identify existing DevTrack files without modifying them.

**Actual prompt:** “Inspect my DevTrack repository and tell me which files and folders currently exist. Do not modify anything.”

**Code0 output:** Enumerated `client/`, `server/`, Vite files, dependencies and Git metadata, and stated no files changed. The same session displayed Copilot CLI protocol mismatch (“protocol 3; CodeZero speaks protocol 4”) and GitHub credential authority errors.

**Verification:** The transcript contains PowerShell inspection calls and the resulting inventory. No separate filesystem recheck was supplied for that point in time.

**Product insight:** A clear CLI compatibility preflight and authentication repair path could prevent early setup friction.

## Example 2 — Express backend planning and execution handoff
**Intent:** Establish Express ES-module architecture, CORS, health endpoint, 404 handling and safe environment configuration.

**Actual prompt excerpt:** “Continue developing my DevTrack MERN Stack Application… TASK: Implement Phase 1 – Express Backend… GET `/api/health`.”

**Code0 output:** Produced a structured plan and approval request. After approval, the task runner repeatedly claimed DevTrack was not checked out, even though an earlier inspection had listed local files. Later verification was blocked by missing MongoDB/JWT environment settings.

**Verification:** The transcript explicitly says no application files were changed in the blocked runs and reports the health check as refused in one attempt. A later user message states the backend was running, but that is not proof the original blocked run succeeded.

**Product insight:** Workspace-context continuity between planning and execution and actionable dependency diagnostics.

## Example 3 — MongoDB authentication
**Intent:** Add register/login, JWT, bcrypt, protected `/api/auth/me`, and tests without exposing secrets.

**Actual prompt excerpt:** “Phase 2: MongoDB and User Authentication… Implement POST `/api/auth/register` and POST `/api/auth/login`… Add automated tests.”

**Code0 output:** Requested permission to install `bcryptjs` and `jsonwebtoken`, generated an approval plan, then reported creating models, controllers, routes and tests. Reported `2 passed, 0 failed, 1 skipped` because `TEST_MONGODB_URI` was not configured.

**Verification:** Test command and summary appear in the transcript; database-backed registration/login/profile integration was explicitly **not verified** by that test run. Later project progress reports working registration, but no independent test artifact is attached here.

**Product insight:** Make skipped integration coverage prominent rather than allowing “tests passed” to be mistaken for complete verification.

## Example 4 — Project/Task CRUD and React UI
**Intent:** Build authenticated project/task APIs and a responsive UI against real API data.

**Actual prompt excerpts:** “Implement the complete Project CRUD module…” and “Implement Phase 4: Professional React Frontend…”

**Code0 output:** Reported owner-scoped Project/Task CRUD and API tests (`4 passed, 0 failed, 1 skipped`); later built React authentication, dashboard, project and task pages. Reported frontend lint passed and Vite production build passed (2,313 modules).

**Verification:** The transcript documents command invocations and reported results; it also explicitly states browser/API smoke testing was not performed in that frontend phase. The candidate subsequently reported successful live register/login, workspace/project/task operations; those are candidate observations, not Code0 test artifacts.

**Product insight:** An execution report should separate static checks, integration checks and browser validation.

## Example 5 — Kanban and analytics iterative development
**Intent:** Add task priority, Kanban, date-filtered analytics and charts without breaking existing data.

**Actual prompt excerpts:** “Upgrade my existing DevTrack MERN application with Phase 1: Advanced Kanban Task Management” and “DevTrack 3.0 — Advanced AI-Powered Project Management SaaS.”

**Code0 output:** Reported Kanban implementation, with `6 passed, 0 failed, 1 skipped`, lint/build passed. For analytics, reported `8 passed, 0 failed, 1 skipped`, lint/build passed, Recharts added. Both summaries explicitly said MongoDB-backed integration checks were skipped and some live behavior was unverified.

**Verification:** These are **Code0-reported** outcomes from the provided transcript, not newly executed tests. No live drag-and-drop or analytics integration test is claimed here.

**Product insight:** Plans should show a coverage matrix with passed, failed, skipped and not-run categories, linked to the affected feature.

## Overall assessment
Code0 helped structure complex full-stack development into reviewable plans and executable tasks, requested permission for dependencies, and reported files and tests. Repeated repository-context failures, CLI compatibility/auth errors, and skipped-test visibility were tangible friction points in the supplied record. The proposed features in this assessment are hypotheses, not proof they are absent from the current product. **Exact session totals and independent benchmark metrics were not recorded.**
