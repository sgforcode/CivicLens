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

The MVP uses a shared public issue register, with common navigation and contextual owner actions. React, Vite, JavaScript/JSX, token-based CSS, and React Router form the frontend stack. Admin interfaces are deferred. Existing backend permissions remain in effect.

### F1 — Scaffold React and JavaScript with Vite

**Status** — Complete. Vite production build and local proxy verified.

**Dependencies** — None

**Files to be affected**

- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/vite.config.js`
- `frontend/index.html`
- `frontend/src/main.jsx`

**Acceptance criteria**

The frontend starts and builds. A Vite development proxy forwards API calls to Express. A separate production API origin uses the configured frontend origin for CORS.

**Verification steps**

Run the frontend dev server and production build. Check proxied API calls and verify production API URL and cross-origin access if applicable.

**Parallel work** — With B1. Coordinate any CORS change with the Express setup.

### F2 — Set up the five core page components

**Status** — Complete. Core screens verified in Chrome.

**Dependencies** — F1

**Files to be affected**

- `frontend/src/pages.jsx`

**Acceptance criteria**

Login, Register, Issue List, Issue Detail, and Create Issue page components exist. Owner editing and deletion are added in F9.

**Verification steps**

Render each core page and check its form or content area.

**Parallel work** — With F3. Individual pages can also proceed independently.

### F3 — Build the shared fetch client

**Status** — Complete. Public and authenticated requests verified against Express.

**Dependencies** — F1 and agreed API contracts

**Files to be affected**

- `frontend/src/service.jsx`

**Acceptance criteria**

The service handles API URLs, JSON responses, and HTTP errors. It sends bearer headers on protected calls and supports public calls without a token.

**Verification steps**

Check requests and responses for public success, protected success, and API errors.

**Parallel work** — With F2 and backend endpoint work.

### F4 — Connect registration, login, and sign-out

**Status** — Complete. Registration, sign-in, verified session restoration, and sign-out passed.

**Dependencies** — F2, F3 to build. B4 for live verification.

**Files to be affected**

- `frontend/src/pages.jsx` (Login and Register)
- `frontend/src/service.jsx`
- `frontend/src/service.jsx`

**Acceptance criteria**

Successful login stores the JWT in localStorage. Reload verifies the saved token through `GET /api/auth/me` and restores the current user ID and role. Protected calls send the bearer token. Sign-out or rejection of the token clears stored sign-in state.

**Verification steps**

Register, log in, reload, inspect a protected request, then verify sign-out and behavior when the token is rejected.

**Parallel work** — With F5.

### F5 — Display, filter, and vote on issues

**Status** — Complete. Category and status filtering, issue detail, and repeat public voting passed.

**Dependencies** — F2, F3 to build. B5 for live verification.

**Files to be affected**

- `frontend/src/pages.jsx` (Issue List and Issue Detail)
- `frontend/src/service.jsx`

**Acceptance criteria**

The list displays title, category, and status. Visitors can filter, view details, and vote repeatedly. The vote button is disabled during a request for that issue and re-enabled on success or failure.

The header hides issue-view tabs for visitors and viewers. Signed-in editors can switch between All issues and My issues. My issues shows reports created by the signed-in user.

**Verification steps**

Browse anonymously, apply filters, open details, and vote repeatedly. Check button state during a request and after an API error.

**Parallel work** — With F4 and F6.

### F6 — Build the controlled create-issue form

**Status** — Complete. Created an issue through the real API and verified the saved detail.

**Dependencies** — F2, F3 to build. F4 and B6 for live verification.

**Files to be affected**

- `frontend/src/pages.jsx` (Create Issue)
- `frontend/src/service.jsx`

**Acceptance criteria**

Title, description, and category are controlled inputs. The form sends a bearer-authenticated request and displays API validation errors.

**Verification steps**

Submit valid and invalid forms as an editor. Confirm a valid issue appears in the list.

**Parallel work** — With F5 and backend submission work.

### F7 — Add routing with react-router-dom

**Status** — Complete. Routing, direct issue links, and reload verified.

**Dependencies** — F2 to wire routes. F4–F6 for full navigation verification.

**Files to be affected**

- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/src/main.jsx`
- `frontend/src/App.jsx`

**Acceptance criteria**

Each core page has a route. Issue details use the issue ID from the URL.

**Verification steps**

Navigate among pages, open a detail URL directly, and refresh it.

**Parallel work** — Route wiring can proceed while pages are connected.

### F8 — Protect routes that require sign-in

**Status** — Complete. Protected reporting redirects to sign-in and restores the destination.

**Dependencies** — F4, F7

**Files to be affected**

- `frontend/src/App.jsx`

**Acceptance criteria**

Signed-out visitors opening Create Issue are redirected to Login. Public routes remain accessible. A rejected token returns protected navigation to Login.

**Verification steps**

Open a protected URL signed out, signed in, and with a rejected token. Check public routes in each state.

**Parallel work** — With backend test development.

### F9 — Add owner editing and deletion

**Status** — Complete for the revised MVP. Owner edit and confirmed deletion passed. Admin interactions are deferred.

**Dependencies** — F8 to wire protected routes. B6 and B7 for live verification.

**Files to be affected**

- `frontend/src/App.jsx`
- `frontend/src/pages.jsx` (Edit Issue and Issue Detail)
- `frontend/src/service.jsx`

**Acceptance criteria**

Owner edit forms expose title, description, and category. Confirmed issue deletion is offered to the owner. Backend admin permissions remain available through their existing API contracts.

**Verification steps**

Verify editing and deletion as the owner and confirm the controls are absent for signed-out visitors and other users.

**Scope** — Admin screens and actions are deferred.

## Verification

### T1 — Verify the API with Jest and Supertest

**Status** — Complete. All 15 Jest and Supertest tests passed against the CommonJS backend on a dedicated PostgreSQL instance, including session-profile authorization.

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

**Status** — Core MVP flows passed in Chrome against Express and isolated PostgreSQL. The register was checked at 360, 768, 1024, and 1440 pixels.

**Dependencies** — F1–F9 and T1 for the full pass.

**Files to be affected**

None planned.

**Acceptance criteria**

Public and owner workflows work through React and Express. Admin permissions remain covered by backend tests.

**Verification steps**

Run both apps and walk through browsing, voting, registration, login, protected navigation, submission, and owner edits and deletion.

**Parallel work** — Verify individual flows as they become available.

## CivicLens Figma audit and implementation backlog

**Status** — Core backlog approved. The approved implementation is integrated on `feature/admin-portal`. Open product decisions and verification scope are recorded below. The completed tasks above describe the MVP baseline. Use React, Vite, JavaScript/JSX, React Router, and token-based CSS in the frontend. Keep Node.js, Express, CommonJS JavaScript, Sequelize, PostgreSQL, and Jest/Supertest in the backend.

### Design and application inventory

Figma MCP returned one page with eleven 1440 px-wide desktop frames. The audit used the hierarchy, design context, and render of all eleven frames, plus the current application source. The read-only inventory found no component, component-set, or instance nodes on Page 1, no local variable collections, and no local paint, text, effect, or grid styles. Page 1 has no prototype starting points or node reactions. Figma reports subscribed libraries including Material 3 Design Kit and Simple Design System. The inspected designs expose literal values and repeated frame patterns. The flow transitions below are inferred from the controls and screen content. No separate mobile, tablet, or interaction-state frames surfaced.

| Figma frame | Existing application and gaps |
| --- | --- |
| [01 · Community issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-128) | Public register already supports category and status filters, anonymous repeat voting, links to details, and fixed newest-first ordering. Add the hero and report entry, public account CTA, four rounded status totals, and a 1002/286 px feed and guide split with a 24 px gap. Replace folder-tab visuals and outlined vote pills with pastel status cards and compact stacked vote tiles. Add row descriptions and dates, title/description search, selectable sorting, pagination, result counts, and the emergency guidance. |
| [02 · Issue details — owner](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-131) | Existing centered detail has metadata, anonymous votes, and owner edit/delete. Reference uses a 952/336 px split with 24 px gap, report ID and reporter line, description/context, three-state progress, latest activity, vote panel, and separate owner actions. Existing issue data provides the current status and timestamps. The public reporter label, display ID format, and historical activity contract require decisions. |
| [03 · Report an issue](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-134) and [05 · Edit your issue](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-140) | Existing protected forms have counters and field limits, validation, and optional free-text category. Reference uses a 936/348 px form and guide split with a 28 px gap, category selector, explicit cancel/back paths, public-data guidance, and an edit status callout. Confirm how a category selector handles existing free-form values. |
| [04 · My issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-137) | Current route reuses the public register filtered by creator. The Figma render shows a dismissible sage success banner, three equal metric cards for total, open, and closed reports, and a full-width reports panel with status/sort controls and View/Edit/Delete per row. The metric cards use 16 px gaps and 14 px radii. The reports panel has 28 px padding and an 18 px radius, and report rows have 22 px padding and 12 px radii. Confirm the post-submit destination, since existing submission takes the user to the new detail. |
| [06 · Sign in](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-143) and [07 · Create an account](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-146) | Existing centered forms already integrate authentication and validation. The reference uses a 592/720 px invitation/form split, community example, guest navigation, and a password visibility control. Keep session restoration and protected return destinations. |
| [08 · Admin — issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-149) | Missing admin workspace. Figma's issues page serves as the dashboard, with four counts, reporter search, status/category filters, selectable sorting, page controls, reporter name, votes and Manage per row. Navigation switches between Issues, Users, and the public community. |
| [09 · Admin — manage issue](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-152) | Missing admin editing UI. Reference pairs a 952 px edit form with a 336 px overview and destructive-action column. One Save publishes details and the selected status. The overview shows reporter, date, votes, saved status, and a link to the public report. |
| [10 · Admin — users](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-155) | Missing admin account directory. Reference shows account and role totals, name/email search, role filtering, per-account report counts, a self-account label, and a 340 px side confirmation that identifies the selected regular account and states that deletion is permanent. |
| [11 · Delete issue confirmation](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-158) | Owner deletion currently uses native confirmation. Figma shows a dedicated 720 px review card with report context, cancel/edit guidance, and explicit confirmation. Reuse its structure with admin wording for moderation. |

The current 64 px header, icon plus 20 px wordmark, 1280 px max-width container, 32 px top spacing, Public Sans and system fallback, and warm orange canvas differ from the 80–81 px Figma header, text-only 25 px Inter Bold wordmark, 64 px gutters at 1440 px, and 44 px main top spacing on register views. The Figma scale uses Inter 40 px Semibold for main headings, 28 px counts, 24 px section headings, 11–16 px supporting text, and commonly 1.45 line height. Extract semantic CSS tokens for cream canvas `#FDF2E5`, surfaces `#FFFCF8`, row fill `#F9F3ED`, ink `#3C2F28`, muted ink `#776357`, guide `#F1DFCD`, pink `#F9D7E5`, lilac `#E9DFEB`, sage `#DFE8DA`, and destructive ink/fill `#9B352D` / `#FCE8E3`. Map compact controls around 8–10 px radius, cards around 12–18 px, and recurring 12/16/20/24/28 px gaps. Reuse existing navigation/session, field and form handling, status, vote, page heading, and feedback patterns. Share status badges, metric cards, data controls, pagination, row actions, guidance panels, and confirmation behavior where their semantics match.

Current CSS already adapts the MVP across narrow and wide widths. Admin tables, admin navigation, the confirmation side panel, and the redesigned community columns still need explicit narrow layouts. Add behavior for loading, empty results, long content, validation, failed saves/deletes, permission denial, and expired sessions, which static desktop frames do not specify.

### Backend evidence and decisions

Routes below are relative to the existing API mount. `GET /issues` and `GET /issues/:id` provide public review, and the list accepts category/status. It lacks reporter data, search, API sorting/pagination, and aggregates. `PUT /issues/:id` validates issue fields but checks ownership even for admins. `PATCH /issues/:id/status` is already admin-only for the three supported statuses. `DELETE /issues/:id` already supports an admin deleting any issue and an editor deleting their own. `DELETE /users/:id` verifies the caller is admin but does not constrain the target role. There is no account directory API. Current authentication checks bearer JWTs and loads the current database role, including on session restoration through `GET /auth/me`. Users have name, email, password hash, role, and timestamps. Issues already carry votes, category, status, timestamps and a nullable creator reference with `ON DELETE SET NULL`.

- Confirmed account deletion policy. Permanently delete the user account and keep all of its issue reports. Preserve the existing PostgreSQL behavior that clears the creator reference with `ON DELETE SET NULL`. The display label for a deleted reporter, recovery from explicit issue deletion, and any deletion or moderation audit history remain open decisions. Frame 11 describes explicit issue deletion as permanent.
- Limit the proposed account-management slice to listing, filtering, and deleting viewer/editor accounts while protecting every admin, including the caller. Confirm viewer visibility and how to label the roles, since frame 10 shows Editor in the table and Resident in the confirmation. Role changes, bans, approval, profile edits, and any admin account lifecycle require separate product decisions. Existing self-registration and first-login promotion continue under the MVP rules.
- Confirm whether the public detail can display a reporter's name, what the CL-prefixed identifier represents, and whether Latest activity requires persisted events beyond the creation event and current status. Admin name lookup can use a narrow projection independently of public attribution. Confirm publishable status behavior for reopened issues and retain unrestricted transitions unless the product defines new rules.
- Confirm category options, sort choices, and count semantics. Proposed defaults are whole-scope summary counts, filtered result totals, newest-first ordering with a stable ID tie-breaker, and five issues per page as pictured. Preserve legacy category values and reset or clamp the page after filter changes or deletion.

### Session migration follow-up

The bearer-token response and browser storage migration is a separate workstream. The admin portal uses the existing sign-in and session contracts, and admin endpoints expose no tokens or credential fields. Before implementing the migration, agree on the session transport, cookie lifetime and scope, CSRF protections, cross-origin development behavior, revocation, and transition for existing sessions. Verify sign-in, sign-out, account deletion, route restoration, and direct API access under the new contract before removing the legacy token responses.

### Implementation progress

| Tasks | Status and evidence |
| --- | --- |
| A1–A3, Q1 | Implemented in `backend/src/routes/admin.routes.js`, `backend/src/controllers/`, `backend/src/queries/admin.queries.js`, and `backend/src/middleware/validation.js`. API reference updated, including the signed-in user’s own display name in the existing session profile. Node syntax checks and all 19 Jest/Supertest tests passed against fresh isolated PostgreSQL. Coverage includes administrator authorization, report queries, atomic edits, simultaneous and stale writes, safe user projections, protected deletion, and report retention. No migration was required. |
| DS1 | Shared CSS colors, typography, radii and page sizing mapped in `frontend/src/styles.css`. Inter is served locally with its license. Figma hierarchy, design context, and renders retrieved for all eleven frames. Compared component geometry, typography, surfaces, status colors, and control sizes with 1440 px Chrome captures, then adjusted filter labels, form controls, and admin report overview styling. |
| C1–C4 | Community register, detail, report/edit, My issues, authentication, and issue confirmation source updated in `frontend/src/pages.jsx` and `frontend/src/styles.css`. Owner confirmation route wired in `frontend/src/App.jsx`. Vite build and live Chrome checks passed for registration and sign-in, report creation and persistence, owner updates and deletion, non-owner restrictions, and repeat anonymous votes. All eight community screens captured at 1440 px and checked for page overflow at six widths. Figma comparison included the My issues success notice and both cancel and delete paths. |
| D1, I1–I2, U1 | Implemented in `frontend/src/App.jsx`, `frontend/src/Admin.jsx`, `frontend/src/AdminRoutes.jsx`, and `frontend/src/admin.css`. Live Chrome verified deep links, admin/regular access, reporter search, editing and status persistence, stale-draft recovery, issue removal, account deletion, and retained orphaned reports. The independent review verified conflict rebasing, explicit overlapping-edit choices, and clearing privileged results after a permission denial. |
| R1, Q2 | Desktop captures reviewed against all eleven Figma frames. Chrome checked page overflow at 320, 360, 768, 1024, 1440, and 1920 px, and verified focus and keyboard interactions for the status filter and confirmation panels. Mobile side panels stack and named admin tables scroll within their own regions. Vite production build passed. |

Input boundaries use a darker derivative of the Figma border color to meet 3:1 contrast against the form and search surfaces. The frontend preserves category free text, with suggestions drawn from stored reports. The existing post-submit destination is the new report detail. Public detail uses the reported date and current status, with a creation event derived from stored data. Public reporter names, display IDs, persisted activity and moderation history, and explicit issue deletion recovery remain separate product decisions. Admin account screens use the current database role labels. Community and admin edit forms warn before leaving via in-app links, sign-out, or page reload with an unsaved draft. Same-document browser Back and Forward are outside that warning coverage.

### 1. Admin backend and authorization

| Task | Dependencies and Figma | Acceptance criteria |
| --- | --- | --- |
| A1 — Protect admin API contracts | B3, B4, B7. [Issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-149), [Users](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-155). | Verify the current role server-side on every admin operation. Return 401 for absent or invalid sessions and 403 for authenticated non-admin callers. Preserve existing public and owner route contracts. Allowlist identifiers, scalar query options and writable fields, and return safe errors and explicit response projections. |
| A2 — Provide admin report queries and moderation | A1, B5–B7. [Issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-149), [Manage issue](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-152), [Confirmation](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-158). | Provide all-report summaries, bounded paging and allowlisted sort, status/category filtering, and report/reporter search with status totals and safe reporter names. Admins can view and update any issue, including orphaned reports. Persist title, description, category and selected status as one atomic save. Reject invalid statuses, over-limit text and attempts to modify votes or creator. Reuse existing deletion and preserve owner-only edit behavior through a dedicated admin write contract. |
| A3 — Provide the account directory and protect deletion targets | A1, B2, B7. [Users](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-155). | Return authorized names, emails, roles, report counts including zero, and account totals for search by name/email and role filtering. Exclude credential fields. Delete only eligible targets using a database predicate or transactional guard that remains correct if the target role changes concurrently. Deletion invalidates the target session on subsequent requests. Verify every report survives account deletion with a cleared creator reference. The existing foreign key already supports this behavior. |

### 2. Figma design system synchronization

| Task | Dependencies and Figma | Acceptance criteria |
| --- | --- | --- |
| DS1 — Map tokens and reusable UI | F1. [Community](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-128), [Forms](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-134), [Admin issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-149), [Admin confirmation panel](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-917). | Map inspected values to semantic CSS properties and document reference-to-token mappings. Apply Inter and shared type, space, radius, color, status and destructive-action variants. Reuse existing component behavior and verify representative controls and states against Figma. Keep the Figma source read-only for this synchronization. |

### 3. Community UI refinement

| Task | Dependencies and Figma | Acceptance criteria |
| --- | --- | --- |
| C1 — Refine the public register | DS1, B5, F5. [Community](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-128). | Match the desktop shell, hero, metric cards, feed and side guide. Support combined status/category filters, title/description search, newest-first default, approved alternate sorts, deterministic paging, and live counts. Implement on the current list contract if suitable and keep anonymous repeat voting. |
| C2 — Refine issue details and report forms | DS1, F6–F9 and decisions on activity, public identity and categories. [Owner detail](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-131), [Report](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-134), [Edit](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-140). | Match the detail panels and form/guidance layouts, render the saved status and supported activity truthfully, and preserve votes and owner actions. Keep 50/100 character limits, field errors, legacy categories, cancel/back navigation and protected return URLs. |
| C3 — Build the owner register and confirmation states | DS1, C2, F5, F9 and approved post-submit destination. [My issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-137), [Delete issue](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-158). | Show only the signed-in user's reports with real totals, filters, sorting, and per-row View/Edit/Delete. Show a dismissible notice after successful reporting according to the agreed navigation. Replace native confirmation with the designed review, cancel, edit and confirmed-delete flow. |
| C4 — Refine sign-in and account creation | DS1, F4, F8. [Sign in](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-143), [Create account](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-146). | Match the two-column invitation and form shell, keep account and community links usable, provide accessible password visibility, and preserve authentication, validation and session restoration. |

### 4. Admin dashboard

| Task | Dependencies and Figma | Acceptance criteria |
| --- | --- | --- |
| D1 — Build the protected admin workspace and overview | A1, A2, DS1, F4, F7. [Admin issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-149), [Admin users](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-155). | Use the issues overview as the dedicated dashboard. Admin navigation identifies the signed-in admin and links to Issues, Users, public community and sign-out. Admin deep links and reloads verify the current session, and regular users cannot render admin data. Show live issue counts with loading, empty and error feedback. Define the admin entry after sign-in while honoring existing authorized return destinations. |

### 5. Admin issue management

| Task | Dependencies and Figma | Acceptance criteria |
| --- | --- | --- |
| I1 — Review the report queue | D1, A2. [Admin issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-149). | Show issue metadata, reporter or approved removed-account label, votes, status and Manage. Apply search, status/category filters, sort, and pagination to actual API results. Keep queue context on return and handle an empty or shortened page. |
| I2 — Manage and delete reports | I1, A2 and any decision on recovery from explicit issue deletion. [Manage issue](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-152), [Delete issue](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-158). | Display report overview and public link. Clearly distinguish selected and saved status. Save details and status together, preserve unsaved input on failure, and show successful changes on the queue and public issue. Provide identity-specific confirmation, cancel without mutation, and update queue totals after deletion. |

### 6. Admin user management

| Task | Dependencies and Figma | Acceptance criteria |
| --- | --- | --- |
| U1 — Browse accounts and confirm deletion | D1, A3 and approved role labels. [Admin users](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-155), [Confirmation panel](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-917). | Show actual account/role totals, name/email search, role filter, and report counts. Label the signed-in account and omit delete actions for administrators. The confirmation panel identifies the selected account and explains that the account will be permanently deleted and its issue reports will remain. Cancel clears the selection. Success refreshes the directory and counts, while failure keeps the selected account and offers recovery. |

### 7. Responsive design and accessibility

| Task | Dependencies and Figma | Acceptance criteria |
| --- | --- | --- |
| R1 — Adapt community and admin flows across widths | DS1 and relevant C/D/I/U slices. [Community](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-128), [Detail](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-131), [Sign in](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-143), [Admin issues](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-149), [Admin users](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-155). | Review adaptations at 360, 768, 1024 and 1440 px. Reflow navigation, filters, metrics, side panels and forms. Preserve column meaning and row actions with an accessible table treatment or equivalent labeled narrow layout. Prevent page overflow and clipping. Verify keyboard order, visible focus, labeled controls, readable contrasts, text zoom and targets, status announcements, and confirmation focus and recovery. Target WCAG 2.2 AA. |

### 8. Functional and visual testing

| Task | Dependencies and Figma | Acceptance criteria |
| --- | --- | --- |
| Q1 — Verify API permissions, moderation and retention | A1–A3, T1. [Manage issue](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-152), [Users](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=26-155). | Run Node syntax checks and Jest/Supertest against isolated PostgreSQL. Cover successful and invalid requests, role denials, stale sessions, admin cross-owner/orphan edits, atomic saves, query validation, sensitive-field exclusion, protected deletion, retained issue records with cleared creator references after account deletion, and existing owner/public regressions. Apply and verify any approved migration on fresh and representative legacy data. |
| Q2 — Verify browser journeys and visual alignment | C1–C4, D1, I1–I2, U1, R1, Q1 and T2. [Figma page with all eleven frames](https://www.figma.com/design/hU3m5uWqmXlouwqmF1wCfT/Civiclens?node-id=0-1). | Run the Vite production build and integrated browser flows for guest, owner, regular non-owner and admin. Check direct links/refresh, search/filter/sort, saved edits/status, cancellation and confirmation, failed operations, empty lists, navigation after deletion, and public regressions. Compare desktop captures for each reference and review responsive and keyboard behavior. |

## Approved product and interaction refinements

Existing completed tasks remain historical. The following tasks extend the integrated portal.

| Priority and task | Dependencies | Acceptance criteria |
| --- | --- | --- |
| P1 — Public reporter privacy and activity | A1–A3, B2, B5–B7 | Public reads and anonymous votes expose no account identity. Owner affordances use a verified per-user ownership marker. Creation, details changes and status changes write genuine events atomically; historical creation derives only from stored creation timestamps. Public activity has no actor identity and is newest-first. |
| P1 — Standard categories and legacy compatibility | P1 privacy/activity contracts, Figma Report and Manage issue | API owns the standard options, including Other. Creation and changed categories are validated. Existing categories remain visible, filterable and can be retained on edits. |
| P1 — Filter aggregation and interactive cards | A2–A3, standard categories | Community, My Issues, admin issues and admin users combine URL-backed filters. Status and role selections reset paging and preserve other filters. Counts cover the entire matching scope before applying the active status or role. |
| P2 — Display IDs and saved-report flow | P1 API and Figma issue frames | One formatter produces CL-0042-style IDs across registers, detail, activity and confirmations. Successful reporting opens saved detail with feedback. Failed requests preserve input. Permanent deletion and account retention rules stay in effect. |
| P2 — Unsaved navigation protection | Existing React Router, Figma confirmation pattern | Meaningful drafts block internal links and Back/Forward with Stay and Discard. Native beforeunload covers refresh and close. Successful saves clear protection before navigation. |
| P3 — Verification and review | P1/P2 | Run isolated API tests, production build, live browser workflows, six viewport widths and desktop Figma comparisons. Record checked behavior and remaining gaps. |

**Deferred** — Authentication migration requires separate explanation and explicit approval. Comprehensive audit logging, soft deletion and recovery, voting changes, new roles or permissions, and new status-transition rules remain deferred.

### Refinement progress

- Backend privacy, standard-category validation and scoped aggregates are implemented. Public issue projections use an optional per-caller ownership marker. The category definition includes lighting, park, public property, roads, traffic signals, uncategorized and Other. Exact stored legacy values remain selectable for the report that already uses them. Null remains valid for an unspecified category.
- The activity migration adds an issue-owned event table. It backfills creation from existing stored timestamps and records subsequent changes in the same transaction as the issue write. Applied to the disposable browser database and verified by the isolated API suite.
- The app uses a single React Router data-route shell around its existing route tree. Chrome verified Back/Forward, Cancel, sign-out, native refresh and focus in the draft confirmation at all six requested widths.
- Figma MCP returned metadata, context and screenshots for affected issue and admin frames. It shows collapsed category selectors and no complete category menu. The confirmation adapts the existing destructive-action frame.

### Refinement verification

- All 22 Jest/Supertest tests passed against isolated PostgreSQL. Coverage includes public data projections, authenticated ownership, true activity, legacy categories, scoped totals, permissions, concurrent voting, monotonic edit revisions and account retention. JavaScript syntax and the Vite production build passed.
- Live Chrome verified server-paged status and role cards, page reset, search, successful and failed reporting, CL issue IDs, private reporter data, persisted activity, and permanent issue deletion. Back and Forward, draft dialog keyboard focus, Cancel, sign-out and native refresh passed. Programmatic headless tab closure did not emit a native prompt, so a user-initiated tab-close confirmation remains unverified.
- Nine affected desktop screens were compared against Figma. Layout checks passed at 320, 360, 768, 1024, 1440 and 1920 px. Selected card outlines, an In progress card in My issues and the existing Viewer role are intentional adaptations. The independent review identified clipped filter labels and a vote/edit timestamp race. Both were corrected and reverified.

## Targeted UI consistency and public navigation fixes

| Task | Reproduced cause | Implemented and verified |
| --- | --- | --- |
| Shared metrics | The owner and account card variants reversed the text and count. The admin hover and selected styles shared the same dark border effect. | `MetricCards.jsx`, `pages.jsx`, `Admin.jsx`, `styles.css`, and `admin.css` now share label-left/count-right alignment, spacing, radii, and semantic tonal selection. Admin issue descriptions and keyboard focus are retained. Compared the supplied screenshots with Figma frames 26:128, 26:137, 26:149, and 26:155 and captured the four corrected layouts in Chrome. |
| Stable filters | List loading cleared the rendered totals, and each selection repeated the grouped count query. | `useFilteredList.js`, `pages.jsx`, and `AdminRoutes.jsx` keep counts by search/category/session scope, keep controls mounted, and cancel stale list requests. The three APIs accept `includeTotals=false` to skip grouped SQL while still calculating the filtered pagination total. Chrome under 430 ms throttling verified unchanged numbers and card positions, one list-only request per settled selection, and latest-result behavior under rapid switching. |
| Public issue navigation | The link already used the numeric ID. An isolated database lacking the activity migration reproduced a detail 500 while its issue list returned 200. The same issue returned 200 after the existing migration, with its original timestamp preserved. | `backend/app.js` checks the activity schema at startup and logs the migration command when needed. No automatic migrations. `Admin.jsx` ignores insignificant text whitespace when determining draft changes and releases the guard after save. Chrome verified authenticated navigation for open, in-progress, closed, orphaned, legacy, and no-activity fixtures, plus Stay, Discard, and navigation after save. The user's database schema was not inspected or changed. |
| Admin status radios | A selected border combined with container and input focus styles. | `admin.css` shares the pastel selection tokens and uses a distinct single keyboard-focus indicator. Chrome verified that selecting a radio leaves the saved status intact until Save succeeds. Compared with Figma frame 26:152 and captured the selected state. |

All 24 Jest/Supertest tests passed on isolated PostgreSQL. Node syntax checks, the Vite production build, and Git whitespace checks passed. Chrome responsive checks passed at 320, 360, 768, 1024, 1440 and 1920 px. Chrome also verified combined search/category/sort preservation, page reset, radio arrow keys, and a single visible keyboard focus indicator. The recording was reviewed as visual context. Throttled live reproduction verified the loading issue because the short clip did not show a complete filter transition. Figma was read-only.

## Local development migration reconciliation

**Complete** — Reconciled the confirmed `civiclens` PostgreSQL database on localhost:5432, schema `public`. Created a private custom-format backup and verified it by restoring to an isolated PostgreSQL instance. The restore matched the source row fingerprints, schema checks and migration history.

- Verified the existing base columns, nullability and defaults, sequence-backed primary keys, unique email constraint and indexes, and creator foreign key with `ON DELETE SET NULL`. Replayed the base migration through Sequelize to reconcile its history entry. The same replay was rehearsed on the restored copy first.
- Applied the vote-default migration and then the activity migration. All five migrations are recorded. Vote counts remain unchanged, and `votes` is now `NOT NULL DEFAULT 0`. Verified identical complete-row fingerprints for all 6 users and 14 issues. The activity table contains exactly 14 creation events at their original issue timestamps, with the expected foreign key and index.
- The restarted nodemon child passed health and detail checks on its configured port 4001. All 14 development public detail requests returned HTTP 200 with their exact creation events. Chrome verified admin sign-in, View public issue, and Latest Activity on three reports in the restored copy. All 24 Jest/Supertest regressions passed against isolated PostgreSQL.
