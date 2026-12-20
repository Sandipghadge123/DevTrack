# DevTrack

DevTrack is a full-stack MERN project and task management application for organizing personal work and collaborating in workspaces. The application combines project planning, role-based workspace access, task tracking, calendar and timeline views, private attachments, analytics, real-time workspace events, and an optional AI Copilot.

This repository is structured for local development and internship/work portfolio review. It does not include a production deployment configuration or public demo/deployment URL.

## Table of Contents

- [Code0 Software Developer Intern](#code0-product-management-assessment)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Repository Structure](#repository-structure)
- [Getting Started](#getting-started)
- [Environment Configuration](#environment-configuration)
- [Running the Application](#running-the-application)
- [API Overview](#api-overview)
- [AI Copilot](#ai-copilot)
- [AWS S3 Attachment Storage](#aws-s3-attachment-storage)
- [Testing](#testing)
- [Security Considerations](#security-considerations)
- [Screenshots](#screenshots)
- [Submission and Git Safety](#submission-and-git-safety)

## Code0 Software Developer Intern

### Code0 AI-Assisted Development Experience

I used the Code0 VS Code extension during the development of DevTrack to explore the codebase, plan implementation tasks, and assist with application development and debugging.

| Development activity | Code0 assistance | Verification and outcome |
| --- | --- | --- |
| Repository exploration | Reviewed the frontend and backend structure and identified relevant components. | Compared the suggested structure with the local repository files. |
| Backend development | Assisted with Express API architecture, authentication, and MongoDB integration planning. | Reviewed the implemented routes, middleware, and configuration. |
| Project and task management | Helped plan and implement project/task CRUD workflows. | Inspected the frontend and backend integration and documented remaining limitations. |
| Frontend development | Assisted with React components, task views, and dashboard workflows. | Reviewed the resulting application structure and available build/lint results. |
| Debugging and testing | Helped identify integration and configuration issues during development. | Distinguished passing checks from skipped database integration tests; no live AWS verification is claimed. |

**Note:** Code0 assistance did not replace manual review. Test results and external-service integrations are reported only to the extent they were actually verified.

| Document | Description |
| --- | --- |
| [Assessment Index](docs/code0-assessment/ASSESSMENT_INDEX.md) | Overview and navigation for the complete assessment. |
| [Product Experience Report](docs/code0-assessment/product-experience.md) | Evaluation of Code0 usage and developer experience. |
| [Improvement Opportunities](docs/code0-assessment/improvement-opportunities.md) | Prioritized product improvement opportunities. |
| [Feature Proposal 1](docs/code0-assessment/proposal-1.md) | Detailed product improvement proposal. |
| [Feature Proposal 2](docs/code0-assessment/proposal-2.md) | Detailed product improvement proposal. |
| [Feature Proposal 3](docs/code0-assessment/proposal-3.md) | Detailed product improvement proposal. |
| [Product Requirements Document](docs/code0-assessment/prd-context-confidence.md) | PRD covering the proposed context and confidence experience. |
| [Code0 Usage Reflections](docs/code0-assessment/code0-usage-reflection.md) | Practical usage examples, observed issues, and validation notes. |

## Key Features

### Projects and workspaces

- Personal and workspace projects
- Workspace creation and workspace member management
- Owner, Admin, Member, and Viewer workspace roles
- Workspace invitations and invitation acceptance/rejection
- Server-side workspace and project authorization

### Task management

- Task creation, editing, status, priority, scheduling and deletion according to role permissions
- Recurring tasks and task dependencies
- Subtasks
- Checklists
- Comments and task activity logs
- Manual time entries and task timers
- Task templates

### Planning and collaboration

- List and Kanban task views
- Task filters and sorting
- Project calendar
- Project timeline/Gantt-style view
- Dashboard analytics
- Workspace real-time updates using Socket.IO

### Attachments and AI

- Private attachment upload, download and deletion
- Configurable local or Amazon S3 attachment storage
- Existing local attachments remain readable when storage is switched
- Responsive AI Copilot panel
- Project-aware chat and task suggestion flows
- Explicit confirmation before AI-suggested task creation

## Technology Stack

### Frontend

- React 19
- Vite
- React Router
- Axios
- Recharts
- Lucide React
- Socket.IO Client
- ESLint

### Backend

- Node.js
- Express 5
- MongoDB and Mongoose
- JWT authentication
- bcryptjs
- Multer
- Socket.IO
- AWS SDK for JavaScript v3
  - Amazon S3
  - Amazon Bedrock Runtime

### Development and validation

- Node.js built-in test runner
- ESLint
- Vite production build

## Architecture

The frontend communicates with a REST API under `/api` and uses bearer JWT authentication. Protected routes restore the current user and the API client attaches the stored token to requests.

The backend:

1. Validates request input.
2. Authenticates protected requests with JWT middleware.
3. Enforces project/workspace/task authorization in controllers and access middleware.
4. Reads/writes MongoDB models through Mongoose.
5. Returns JSON responses through shared application error handling.
6. Uses Socket.IO for workspace-related real-time events.

Attachment files are handled separately from their MongoDB metadata. The attachment's storage provider identifies whether a record is backed by local private storage or S3. S3 objects are accessed through authenticated backend endpoints rather than public object URLs.

AI requests are authenticated and project-aware. The configured provider is selected on the backend. Mock mode provides clearly labeled demo responses for local development; the Bedrock provider uses the Bedrock Runtime Converse API when properly configured and available.

## Repository Structure

```text
DevTrack/
├── client/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   │   └── analytics/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── public/
│   └── package.json
├── server/
│   ├── src/
│   │   ├── ai/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── realtime/
│   │   ├── routes/
│   │   ├── utils/
│   │   └── validators/
│   ├── test/
│   ├── .env.example
│   └── package.json
└── README.md
```

`server/private-storage/` is local private attachment storage and is excluded from Git. Generated dependencies and build output should also remain untracked.

## Getting Started

### Prerequisites

- Node.js and npm
- MongoDB running locally or an accessible MongoDB URI
- AWS configuration only when using S3 attachment storage or the Bedrock AI provider

### Install dependencies

From the repository root:

```bash
cd server
npm install

cd ../client
npm install
```

### Create local environment configuration

Create `server/.env` from `server/.env.example`:

```bash
cd server
cp .env.example .env
```

On Windows Command Prompt, use:

```bat
copy .env.example .env
```

Update local values without adding real secrets to the example file or committing `server/.env`.

## Environment Configuration

The example environment file contains placeholders for:

```dotenv
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/devtrack
JWT_SECRET=PASTE_YOUR_NEW_RANDOM_SECRET_HERE
NODE_ENV=development
ATTACHMENT_STORAGE=local
AWS_REGION=ap-south-1
AWS_S3_BUCKET=your-bucket-name
AI_PROVIDER=mock
AI_AWS_REGION=ap-south-1
BEDROCK_INFERENCE_PROFILE_ID=apac.amazon.nova-lite-v1:0
```

Notes:

- `JWT_SECRET` should be a random secret of at least 32 characters.
- `ATTACHMENT_STORAGE` supports `local` and `s3`.
- AWS credentials must be supplied through the AWS SDK default credential provider chain. Do not put AWS secret keys in this README, `.env.example`, application source or Git.
- `AI_PROVIDER=mock` is the local demo default. Mock mode is blocked when `NODE_ENV=production`.
- `AI_PROVIDER=bedrock` requires AWS account/model access and region/profile configuration.
- `TEST_MONGODB_URI` may be used for isolated database-backed integration tests; it should never reference production data.

## Running the Application

Start MongoDB, then run the backend:

```bash
cd server
npm start
```

For backend development with automatic restart:

```bash
cd server
npm run dev
```

In another terminal, run the frontend:

```bash
cd client
npm run dev
```

Default local URLs:

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api`
- Health endpoint: `http://localhost:5000/api/health`

The backend CORS configuration is currently configured for the local frontend origin. Deployment requires a reviewed CORS/origin configuration.

## API Overview

The following route groups are mounted by the backend:

| Route group | Purpose |
| --- | --- |
| `/api/auth` | Registration, login and current-user lookup |
| `/api/projects` | Project CRUD and project access |
| `/api/tasks` | Task CRUD and nested subtasks/checklist/comments/activity/time routes |
| `/api/tasks/:taskId/attachments` | Attachment listing, upload, download and delete |
| `/api/workspaces` | Workspace CRUD, members and invitations |
| `/api/analytics` | Dashboard analytics |
| `/api/task-templates` | Task templates and template-based task creation |
| `/api/ai` | AI status, chat, suggestions and confirmed task creation |

Selected task detail routes include:

- `GET/POST /api/tasks/:taskId/subtasks`
- `PATCH/DELETE /api/tasks/:taskId/subtasks/:subtaskId`
- `POST/PATCH/DELETE /api/tasks/:taskId/checklist[/:itemId]`
- `GET/POST /api/tasks/:taskId/comments`
- `PATCH/DELETE /api/tasks/:taskId/comments/:commentId`
- `GET /api/tasks/:taskId/activity`
- `GET/POST /api/tasks/:taskId/time`
- Timer start/stop and manual time routes

Workspace routes include workspace/member/invitation management under `/api/workspaces`.

Protected routes require a bearer JWT. Authorization is checked on the server; frontend role controls are not treated as the security boundary.

## AI Copilot

The frontend includes a responsive floating AI Copilot panel. It can use the selected authorized project for:

- Project-aware chat
- Project/task summary requests
- Task and subtask suggestions
- Structured task draft previews
- Explicit confirmation before task creation

Suggestions can contain a title, description, priority, subtasks and checklist items. Suggested task creation is a separate confirmation flow and is restricted by project/workspace RBAC. Viewer and read-only users cannot create tasks.

### Mock/demo mode

When `AI_PROVIDER=mock`:

- The backend uses a local mock provider.
- Mock/demo responses are clearly labeled in the API/UI.
- Suggestions based on project/task data are presented as simulated suggestions rather than database facts.
- Mock mode is intended for local development and testing.
- The mock provider is rejected in production.

Mock/demo mode does not represent a live model response.

### Amazon Bedrock integration

When `AI_PROVIDER=bedrock`, the backend is implemented to call Amazon Bedrock Runtime using the Converse API.

The configured inference profile identifier is:

```text
apac.amazon.nova-lite-v1:0
```

This README does not claim live Bedrock inference works. AWS account/model access, inference-profile availability, region support, credentials and IAM permissions must be verified separately. Until that verification is complete and the runtime successfully performs an authenticated Converse request, use mock/demo mode for local development and report Bedrock as configured but not live-verified.

Before enabling Bedrock, configure the runtime region and credentials/provider chain, grant the required Bedrock invocation permission, set `AI_PROVIDER=bedrock`, and test from an authenticated DevTrack request.

## AWS S3 Attachment Storage

Attachment storage is selected with `ATTACHMENT_STORAGE`:

- `local`: uses private local disk storage under `server/private-storage/`
- `s3`: uses Amazon S3 objects

S3 objects use unpredictable keys and are private. DevTrack serves downloads through authenticated backend endpoints; it does not generate public object URLs.

Existing local attachment records have a storage-provider identifier and remain accessible as local attachments. Switching the active provider to S3 does not automatically migrate or delete existing local files.

For S3 activation:

1. Create/select a private S3 bucket.
2. Enable S3 Block Public Access settings.
3. Configure the runtime principal with only the required object operations for the intended attachment prefix.
4. Configure AWS credentials externally through the SDK default credential provider chain.
5. Set `ATTACHMENT_STORAGE=s3`, `AWS_REGION`, and `AWS_S3_BUCKET`.
6. Restart the backend and verify an authenticated upload/download/delete flow.

No real AWS resources or credentials should be modified or committed as part of repository setup.

## Testing

Run backend tests:

```bash
cd server
npm test
```

Run frontend lint:

```bash
cd client
npm run lint
```

Create a frontend production build:

```bash
cd client
npm run build
```

Database-backed integration tests may require:

```dotenv
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/devtrack_test
```

Use an isolated test database only. Do not run integration tests against MongoDB containing production or real user data.

Test coverage is organized around:

- Authentication and validators
- Workspace roles and permissions
- Task RBAC
- Task/attachment validators
- Local attachment storage behavior
- Mocked S3 operations
- Mock AI provider behavior and Bedrock configuration checks

A passing unit/mock suite should not be presented as proof of real AWS connectivity or database-backed integration unless those services were actually exercised.

## Security Considerations

- JWT is required for protected API routes.
- Passwords are handled through application authentication dependencies/utilities; JWT secrets and database credentials must remain local.
- Workspace/project/task permissions should be enforced by the backend.
- Role checks in the frontend improve UX but are not a security boundary.
- Input and file metadata/signatures are validated.
- Attachments are private and downloads/deletes are authenticated.
- S3 objects use non-public storage and unpredictable keys.
- AWS credentials should come from the SDK default credential provider chain, not source control.
- Environment files, private attachment storage, MongoDB dumps, dependencies and build output must not be committed.
- Production deployments should review CORS, TLS, secret management, IAM permissions, logs and dependency security.
- Real MongoDB data and AWS resources should not be modified or deleted for local testing.

## Application Screenshots

The following screenshots show the implemented application interface. The AI Copilot examples represent demo/mock responses, not live Amazon Bedrock inference.

> **Personal information notice:** Several screenshots show application profile/sidebar information and team email addresses. Before public publishing, review and redact visible names, email addresses and other identifying details—especially in the workspace member/invitation views. In the reviewed files, [workspaces1.png](docs/screenshots/workspaces1.png) and [workspaces2.png](docs/screenshots/workspaces2.png) visibly include team member and invitation email addresses, and many application screenshots visibly include the signed-in profile area.

### Workspace Overview

![DevTrack workspace overview](docs/screenshots/overview.png)

*Workspace overview highlighting project, task, completion and overdue metrics.*

![DevTrack overview dashboard](docs/screenshots/overview1.png)

*Additional workspace overview view showing dashboard content and navigation.*

![DevTrack overview analytics](docs/screenshots/overview2.png)

*Workspace overview state showing project and task activity information.*

![DevTrack overview details](docs/screenshots/overview3.png)

*Additional overview presentation of workspace performance information.*

### Projects

![DevTrack projects page](docs/screenshots/projects.png)

*Projects page displaying project cards, status information and project actions.*

![DevTrack workspace projects](docs/screenshots/projects1.png)

*Workspace-scoped project view with workspace selection and project filtering.*

### Team Workspaces

![DevTrack team workspaces](docs/screenshots/workspaces.png)

*Team workspace management interface for workspace selection and workspace details.*

![DevTrack workspace members](docs/screenshots/workspaces1.png)

*Workspace member management with role assignment and team invitation controls.*

![DevTrack workspace invitations](docs/screenshots/workspaces2.png)

*Workspace invitation management interface showing invitation and account-status information.*

### Task Management

![DevTrack task board](docs/screenshots/Task-board.png)

*Kanban task board organized into To Do, In Progress and Done columns.*

![DevTrack task board view](docs/screenshots/task-board1.png)

*Additional task board view showing project-specific task organization.*

![DevTrack task management view](docs/screenshots/task-board2.png)

*Task management interface showing task details and status/priority controls.*

![DevTrack task board detail](docs/screenshots/task-board3.png)

*Additional task board state with task metadata and workflow actions.*

![DevTrack task board state](docs/screenshots/task-board4.png)

*Additional task board presentation for project task tracking.*

### Calendar

![DevTrack calendar](docs/screenshots/calendar.png)

*Monthly calendar view for reviewing due tasks across projects.*

![DevTrack calendar view](docs/screenshots/calendar1.png)

*Additional calendar presentation showing scheduled task information.*

### Timeline

![DevTrack project timeline](docs/screenshots/Timeline.png)

*Timeline/Gantt-style view for project dates, milestones and task schedules.*

![DevTrack timeline detail](docs/screenshots/Timeline1.png)

*Additional timeline view showing project schedule and task timeline content.*

![DevTrack timeline state](docs/screenshots/Timeline2.png)

*Additional timeline presentation for project planning and milestone tracking.*

### AI Copilot

![DevTrack AI Copilot in demo mode](docs/screenshots/ai-copilot.png)

*AI Copilot interface in demo/mock mode, showing project-aware suggested-task workflow and explicit task creation confirmation. This screenshot does not demonstrate live Amazon Bedrock inference.*

## Submission and Git Safety

Before submission:

1. Review `git status` and the staged file list.
2. Confirm `server/.env`, AWS credentials, private attachments and MongoDB dumps are ignored and/or not staged.
3. Run backend tests, frontend lint and the production build.
4. Confirm mock or live provider status in the UI and documentation.
5. Add verified screenshots rather than unverified placeholders.
6. Do not commit or push as part of README-only documentation work unless separately requested.
