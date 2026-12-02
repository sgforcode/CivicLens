# CivicLens task decomposition

The backend uses Node.js, Express.js, plain JavaScript with CommonJS, and Sequelize. Paths describe the current backend implementation and planned frontend work.

Sequelize remains the database layer and uses the PostgreSQL driver `pg`. The existing authentication uses bearer JWTs. React stores the token in `localStorage`. First successful login intentionally promotes self-registered viewers to editors. Account activation, bans, email verification, and admin approval are outside the current scope.

## Backend

### B1 — Restore the CommonJS Express entry point and separate app import from server startup

**Status** — Complete. JavaScript syntax checks and the Supertest import check passed. A live `GET /` returned 200 after `npm start`.

**Dependencies** — None

**Files to be affected**

- `backend/package.json`
- `backend/package-lock.json`
- `backend/app.js`

**Acceptance criteria**

Existing routes stay mounted. Supertest can import the Express app without opening a listener.

**Verification steps**

Check JavaScript syntax and run the Supertest health check. Start the server with `npm start` against a test database and check the health route over HTTP.

**Parallel work** — With F1.

### B2 — Standardize Sequelize configuration and migrations

**Status** — Complete. Verified fresh and legacy migrations, vote defaults, creator cleanup, and startup with an unavailable database.

**Dependencies** — B1

**Files to be affected**

- `backend/db.js`
- `backend/app.js`
- `backend/config/`
- `backend/.sequelizerc`
- `backend/migrations/`
- `backend/src/models/`

**Acceptance criteria**

Keep Sequelize with pg. API and CLI share environment-specific configuration. Migrations support fresh and existing databases. Backfill null vote counts to zero, then enforce a non-null column and zero default in the database and model. The creator reference stays nullable in the database and Sequelize model, with ON DELETE SET NULL on the foreign key. Startup checks connectivity before listening. Migrations own schema changes.

**Verification steps**

Migrate an empty database and a representative copy of an existing database. Verify preserved rows, vote defaults, foreign key behavior, and startup with an unavailable database.

**Parallel work** — With B3.

### B3 — Validate API inputs and allowlist writable fields

**Status** — Complete. Verified invalid IDs, filters, JSON, body fields, and status values.

**Dependencies** — B1

**Files to be affected**

- `backend/src/middleware/`

**Acceptance criteria**

Validate positive integer IDs, scalar filters, status values, and request bodies. Each operation accepts only its allowed fields. Sequelize queries use fixed fields and validated values.

**Verification steps**

Exercise malformed IDs, array-valued filters, invalid statuses, and disallowed fields.

**Parallel work** — With B2.

### B4 — Verify bearer JWTs and promote viewers on login

**Status** — Complete. Verified bearer authentication, role promotion, password change, and legacy credentials.

**Dependencies** — B2, B3

**Files to be affected**

- `backend/src/routes/auth.routes.js`
- `backend/src/controllers/auth.controller.js`
- `backend/src/middleware/validate.js`

**Acceptance criteria**

Registration starts at viewer. Successful login promotes only viewers to editor. Protected routes parse Authorization: Bearer <token>, verify the JWT, and load the current user and role from the database. Preserve the existing password-change flow.

**Verification steps**

Test valid, missing, malformed, and expired tokens and tokens for deleted users. Check roles after successful and failed login, including editor and admin accounts.

**Parallel work** — With B5.

### B5 — Implement public browsing, filtering, and voting

**Status** — Complete. Verified public browsing, combined filters, missing issues, and sequential and concurrent voting.

**Dependencies** — B2, B3

**Files to be affected**

- `backend/src/routes/issues.routes.js`
- `backend/src/controllers/issues.controller.js`

**Acceptance criteria**

List and detail are public. Category and status filters can be combined. Repeated anonymous votes count through Sequelize's atomic increment. The API has no per-client cooldown.

**Verification steps**

Browse without a token, check combined filters and missing issues, and verify the final count after sequential and concurrent votes.

**Parallel work** — With B4. Coordinate shared issue files with B6 and B7.

### B6 — Implement submission and owner edits

**Status** — Complete. Verified creation defaults, field restrictions, and owner-only updates.

**Dependencies** — B2–B4

**Files to be affected**

- `backend/src/routes/issues.routes.js`
- `backend/src/controllers/issues.controller.js`

**Acceptance criteria**

Editors and admins can submit issues. The API sets the creator from the verified JWT user, status to open, and votes to zero. Owners may edit title, description, and category.

**Verification steps**

Check creator and defaults. Test owner and non-owner edits and rejection of client-supplied status, votes, and creator fields on create and edit.

**Parallel work** — With the user-deletion portion of B7. Coordinate issue-file edits.

### B7 — Implement status moderation and deletion

**Status** — Complete. Verified admin status changes and user deletion, owner and admin issue deletion, and creator cleanup.

**Dependencies** — B2–B4

**Files to be affected**

- `backend/src/routes/issues.routes.js`
- `backend/src/controllers/issues.controller.js`
- `backend/src/routes/users.routes.js`
- `backend/src/controllers/users.controller.js`
- `backend/src/middleware/requireRole.js`

**Acceptance criteria**

Only admins may change any issue's status or delete users. Supported statuses are open, in_progress, and closed, with transitions allowed between them. Editors may delete their own issues, and admins may delete any issue. User deletion preserves issues and clears createdBy.

**Verification steps**

Compare editor and admin requests, reject unsupported statuses, and confirm an issue survives deletion of its creator.

**Parallel work** — User deletion can proceed alongside B6. Coordinate shared issue files.

## Frontend

### F1 — Scaffold React and TypeScript with Vite

**Dependencies** — None

**Files to be affected**

- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/tsconfig*.json`
- `frontend/vite.config.ts`
- `frontend/index.html`
- `frontend/src/main.tsx`
- `backend/app.js` (CORS if deployed separately)

**Acceptance criteria**

The frontend starts, type-checks, and builds. A Vite development proxy forwards API calls to Express. A separate production API origin uses the configured frontend origin for CORS.

**Verification steps**

Run the frontend dev server, type check, and build. Check proxied API calls and verify production API URL and cross-origin access if applicable.

**Parallel work** — With B1. Coordinate any CORS change with the Express setup.

### F2 — Set up the five core page components

**Dependencies** — F1

**Files to be affected**

- `frontend/src/pages/`

**Acceptance criteria**

Login, Register, Issue List, Issue Detail, and Create Issue page components exist. Edit Issue and admin user deletion are added in F9.

**Verification steps**

Render each core page and check its form or content area.

**Parallel work** — With F3. Individual pages can also proceed independently.

### F3 — Build the typed fetch client

**Dependencies** — F1 and agreed API contracts

**Files to be affected**

- `frontend/src/api/client.ts`
- `frontend/src/api/types.ts`

**Acceptance criteria**

The service handles API URLs, JSON responses, and HTTP errors. It sends bearer headers on protected calls and supports public calls without a token.

**Verification steps**

Check requests and responses for public success, protected success, and API errors.

**Parallel work** — With F2 and backend endpoint work.

### F4 — Connect registration, login, and sign-out

**Dependencies** — F2, F3 to build. B4 for live verification.

**Files to be affected**

- `frontend/src/pages/` (Login and Register)
- `frontend/src/auth/`
- `frontend/src/api/client.ts`

**Acceptance criteria**

Successful login stores the JWT in localStorage. Reload restores stored sign-in state. Protected calls send the bearer token. Sign-out or rejection of the token clears stored sign-in state.

**Verification steps**

Register, log in, reload, inspect a protected request, then verify sign-out and behavior when the token is rejected.

**Parallel work** — With F5.

### F5 — Display, filter, and vote on issues

**Dependencies** — F2, F3 to build. B5 for live verification.

**Files to be affected**

- `frontend/src/pages/` (Issue List and Issue Detail)
- `frontend/src/components/` (filters and voting)
- `frontend/src/api/`

**Acceptance criteria**

The list displays title, category, and status. Visitors can filter, view details, and vote repeatedly. The vote button is disabled during a request for that issue and re-enabled on success or failure.

**Verification steps**

Browse anonymously, apply filters, open details, and vote repeatedly. Check button state during a request and after an API error.

**Parallel work** — With F4 and F6.

### F6 — Build the controlled create-issue form

**Dependencies** — F2, F3 to build. F4 and B6 for live verification.

**Files to be affected**

- `frontend/src/pages/` (Create Issue)
- `frontend/src/components/IssueForm.tsx`
- `frontend/src/api/`

**Acceptance criteria**

Title, description, and category are controlled inputs. The form sends a bearer-authenticated request and displays API validation errors.

**Verification steps**

Submit valid and invalid forms as an editor. Confirm a valid issue appears in the list.

**Parallel work** — With F5 and backend submission work.

### F7 — Add routing with react-router-dom

**Dependencies** — F2 to wire routes. F4–F6 for full navigation verification.

**Files to be affected**

- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/src/main.tsx`
- `frontend/src/App.tsx`

**Acceptance criteria**

Each core page has a route. Issue details use the issue ID from the URL.

**Verification steps**

Navigate among pages, open a detail URL directly, and refresh it.

**Parallel work** — Route wiring can proceed while pages are connected.

### F8 — Protect routes that require sign-in

**Dependencies** — F4, F7

**Files to be affected**

- `frontend/src/auth/RequireSession.tsx`
- `frontend/src/App.tsx`

**Acceptance criteria**

Signed-out visitors opening Create Issue are redirected to Login. Public routes remain accessible. A rejected token returns protected navigation to Login.

**Verification steps**

Open a protected URL signed out, signed in, and with a rejected token. Check public routes in each state.

**Parallel work** — With backend test development.

### F9 — Add owner editing and admin controls

**Dependencies** — F8 to wire protected routes. B6 and B7 for live verification.

**Files to be affected**

- `frontend/src/App.tsx`
- `frontend/src/pages/` (Edit Issue, Issue Detail, admin user deletion)
- `frontend/src/components/` (shared issue form and moderation controls)
- `frontend/src/api/`

**Acceptance criteria**

Owner edit forms expose title, description, and category. Editors can delete their own issues. Admins can change any issue's status, delete any issue, and delete users.

**Verification steps**

Walk through the UI as an owner, another editor, and an admin. Confirm the UI reflects permissions and API results.

**Parallel work** — Owner editing and user-deletion UI can proceed independently.

## Verification

### T1 — Verify the API with Jest and Supertest

**Status** — Complete. All 14 Jest and Supertest tests passed against the CommonJS backend on a dedicated PostgreSQL instance.

**Dependencies** — B2 for database setup. B3–B7 for their corresponding endpoint tests.

**Files to be affected**

- `backend/package.json`
- `backend/package-lock.json`
- `backend/jest.config.*`
- `backend/tests/`

**Acceptance criteria**

Use a dedicated PostgreSQL test database. Run database integration suites serially and reset and seed data before each test. Cover migrations, bearer auth, role promotion, filtering, repeat and concurrent voting, owner field restrictions, admin moderation, and creator cleanup.

**Verification steps**

Apply migrations and run Jest. Await all concurrent vote requests before asserting the final count. Verify that tests pass independently and as a suite.

**Parallel work** — Write tests alongside endpoint work and run them while frontend work continues.

### T2 — Verify integrated browser flows

**Dependencies** — F1–F9 and T1 for the full pass.

**Files to be affected**

None planned.

**Acceptance criteria**

Public, editor, and admin workflows work through React and Express.

**Verification steps**

Run both apps and walk through browsing, voting, registration, login, protected navigation, submission, owner edits and deletion, and admin moderation.

**Parallel work** — Verify individual flows as they become available.
