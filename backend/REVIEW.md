# CivicLens backend review

## Starting point and dependency order

The initial backend had working JavaScript registration, login, password change, anonymous issue reads, and editor issue writes. The server opened its listener before authenticating to PostgreSQL, and schema changes depended in part on Sequelize synchronization. Two additive migrations existed, but a fresh database had no baseline migration. Authentication loaded users from the database, but login overwrote existing roles. Issue writes accepted fields outside the owner's authority and issue deletion supported owners only.

B1 was pending. B2 through B7 were partially implemented. T1 was pending because there was no automated test runner or suite. The dependency order is B1, B2 and B3, B4 and B5, B6 and B7, then the full T1 pass. B6 and B7 share issue route and controller changes.

## Decisions

- Keep the original Node.js, Express.js, CommonJS JavaScript, and Sequelize stack. The root `app.js` exports the Express app, and direct execution waits for a successful PostgreSQL connection before listening. Apply migrations before starting the server.
- Keep the existing route paths and success response fields for retained endpoints. Use separate endpoints for voting and admin status changes so owner edits cannot change those fields.
- Treat the current database user and role as authoritative on protected requests. Registration creates viewers, and successful login conditionally promotes viewers while preserving editor and admin roles.
- Derive issue ownership and defaults on the server. Keep creator references nullable and use the foreign key to clear ownership when a user is deleted.
- Run API integration checks against disposable databases created for individual tests on a dedicated PostgreSQL instance. This isolates cases without clearing existing database tables.

## Scope and handoff notes

- Admin accounts require a provisioning process outside public registration. The admin deletion route accepts a known user ID. The backend task list does not define a users search or list endpoint.
- Anonymous repeat voting has no per-client cooldown by design.
- Browser and frontend verification belongs to T2. See [API.md](API.md) for the client contract.

## Dependency audit

The runtime npm audit flags Sequelize's transitive `uuid` dependency for [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq). The advisory applies to specific UUID v3, v5, and v6 calls that supply a buffer. The installed Sequelize runtime uses UUID v1 and v4. The audit's automatic remediation would downgrade Sequelize across major versions. Track the upstream dependency update and reassess when it is available.

The full audit reported 24 moderate package findings and no high or critical findings. The additional advisory families are `glob` and `minimatch` in CLI and test tooling. Keep development dependencies out of the runtime deployment and track patched upstream versions.

## Operational verification

From `backend/`, install dependencies, set the database and JWT environment, then run `npm run migrate` and `npm start`. The migration CLI and server share `config/config.js`. The API loads `backend/.env` if present. Environment variables supplied by the process take precedence.

- Set `DB_URL` for development or production, or provide `DB_USER`, `DB_PWD`, `DB_HOST`, `DB_PORT`, and `DB_NAME` for a field-based connection. URLs accept PostgreSQL TCP connections and documented SSL settings in the config.
- Set `JWT_KEY` to a strong, environment-specific secret. `SALT` is an optional bcrypt cost override. The default is 12.
- `HOST` and `PORT` default to `127.0.0.1` and `3000`. Set `CORS_ORIGIN` when the client calls the API directly from a separate origin. It defaults to the legacy `http://localhost:4002`.
- Use `TEST_DB_URL` pointing to a dedicated disposable PostgreSQL instance to run `npm test`. The role must have `CREATEDB` permission. The integration suite creates a fresh database for each test and retains it until the disposable instance is removed. It does not reset or drop existing databases.
- Use `node --check` to check JavaScript syntax. `npm test` runs Jest serially against the same JavaScript modules used by the server.

The backend review checked the complete request path through middleware, controllers, Sequelize, and PostgreSQL. It verified role and ownership enforcement, bounded input validation, sanitized error responses, transactional migration and vote backfill, nullable creator integrity, and atomic votes. The API contract documents the legacy response field names and authorization status codes.

The upgrade was verified on isolated fixtures representing empty and legacy databases. Deployment to an existing environment still requires applying the migrations against the intended database. Browser verification remains in T2.
