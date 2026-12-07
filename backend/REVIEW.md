# CivicLens backend review

## Historical starting point

The initial backend had working JavaScript registration, login, password change, anonymous issue reads, and editor issue writes. The server opened its listener before authenticating to PostgreSQL, and schema changes depended in part on Sequelize synchronization. Two additive migrations existed, but a fresh database had no baseline migration. Authentication loaded users from the database, but login overwrote existing roles. Issue writes accepted fields outside the owner's authority and issue deletion supported owners only.

## Current implementation

- The backend uses Node.js, Express, CommonJS JavaScript, and Sequelize. The root `app.js` exports the Express app. Direct execution checks PostgreSQL connectivity and the issue activity schema before listening.
- Existing endpoints retain their response fields. Voting and direct admin status changes have dedicated endpoints. Owner edits are limited to title, description, and category.
- Treat the current database user and role as authoritative on protected requests. Registration creates viewers, and successful login conditionally promotes viewers while preserving editor and admin roles.
- Admin accounts are provisioned outside public registration. The admin directory supports search, role filters, sorting, and pagination. Administrators can delete viewers and editors by ID. The database clears the creator reference and preserves reports, activity, and votes. Every admin account is protected from deletion.
- Administrators can list and review issues, edit details and status in one transaction, and use the existing issue deletion endpoint. Admin edits can supply the last observed `updatedAt` value to reject stale drafts.
- Public issue details include activity for creation, detail edits, and status changes. The activity migration backfills creation events using stored issue timestamps. Anonymous repeat voting remains supported, with each vote incremented atomically.

See [API.md](API.md) for the current client contract.

## Dependency audit

The original runtime npm audit flagged Sequelize's transitive `uuid` dependency for [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq). The review identified UUID v1 and v4 usage in the installed Sequelize runtime and recorded that the suggested automatic remediation would downgrade Sequelize across major versions.

That full audit reported 24 moderate findings and zero high or critical findings. It also identified `glob` and `minimatch` advisories in CLI and test tooling. These counts are historical.

## Operational verification

From `backend/`, install dependencies, set the database and JWT environment, then run `npm run migrate` and `npm start`. The migration CLI and server share `config/config.js`. The API loads `backend/.env` if present. Environment variables supplied by the process take precedence.

- Set `DB_URL` for development or production, or provide `DB_USER`, `DB_PWD`, `DB_HOST`, `DB_PORT`, and `DB_NAME` for a field-based connection. URLs accept PostgreSQL TCP connections and documented SSL settings in the config.
- Set `JWT_KEY` to a strong, environment-specific secret. `SALT` is an optional bcrypt cost override. The default is 12.
- `HOST` and `PORT` default to `127.0.0.1` and `3000`. Set `CORS_ORIGIN` when the client calls the API directly from a separate origin. It defaults to the legacy `http://localhost:4002`.
- Use `TEST_DB_URL` pointing to a dedicated disposable PostgreSQL instance to run `npm test`. The role must have `CREATEDB` permission. The integration suite creates a fresh database for each test and retains it until the disposable instance is removed. It does not reset or drop existing databases.
- Use `node --check` to check JavaScript syntax. `npm test` runs Jest serially against the same JavaScript modules used by the server.

The backend review checked the complete request path through middleware, controllers, Sequelize, and PostgreSQL. It verified role and ownership enforcement, bounded input validation, sanitized error responses, transactional migration and vote backfill, nullable creator integrity, and atomic votes. The API contract documents the legacy response field names and authorization status codes.

The upgrade was verified on isolated fixtures representing empty and legacy databases. The development migration reconciliation and subsequent browser verification are recorded in [tasks.md](../tasks.md).
