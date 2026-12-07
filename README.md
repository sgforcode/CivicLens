# CivicLens

CivicLens is a community issue tracker. Residents can report local problems, follow their progress, and vote on issues that affect them. Administrators can manage reports and registered accounts from a dedicated workspace.

## What you can do

- **Visitors** can browse, search, and filter public reports, view issue details and activity, and vote on open or in-progress issues. Closed issues retain their vote count. Voting resumes if an administrator reopens the issue.
- **Residents** can register, sign in, submit reports, and manage their own reports under **My issues**. A report has a title of up to 50 characters, a description of up to 100 characters, and an optional category.
- **Administrators** can search and filter the full issue queue, edit details, change status, and delete issues. They can also search the account directory and delete regular accounts while preserving those accounts’ reports, activity, and vote counts. Admin accounts are protected from deletion.

After sign-in, residents go to the [Community dashboard](http://localhost:5173/issues) and administrators go to the [Admin dashboard](http://localhost:5173/admin/issues). Public registration creates a viewer account, and the first successful sign-in promotes it to editor. Admin accounts are provisioned separately.

## Stack and project structure

| Area | Stack and files |
| --- | --- |
| Frontend | React, React Router, Vite, JavaScript and JSX, token-based CSS in [frontend/](frontend/) |
| Backend | Node.js, Express, and CommonJS JavaScript in [backend/](backend/) |
| Database | PostgreSQL via Sequelize and `pg`. Schema changes live in [backend/migrations/](backend/migrations/). |
| Backend tests | Jest and Supertest suites in [backend/tests/](backend/tests/) |

## Run locally

You’ll need Node.js 22.12 or later, npm, and a running PostgreSQL instance with a development database. Create the database and give your application role permission to apply migrations.

### 1. Configure and start the API

Create `backend/.env` using your own local credentials and a strong, unique JWT signing secret.

```dotenv
DB_URL=postgresql://your_db_user:your_db_password@127.0.0.1:5432/civiclens
JWT_KEY=replace-with-a-strong-random-secret
```

From the repository root, enter the backend directory, install dependencies, apply migrations, and start the development server.

```sh
cd backend
npm ci
npm run migrate
npm run dev
```

The API listens at `http://127.0.0.1:3000` by default. Check it with `curl http://127.0.0.1:3000/`. A running API returns `{"status":"ok"}`. Set `HOST` or `PORT` in the backend environment to change the bind address.

### 2. Start the frontend

In a second terminal, start from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite, typically [http://localhost:5173](http://localhost:5173). Vite proxies API requests to the default backend address. If the backend runs on a different host or port, set `CIVICLENS_API_TARGET` in `frontend/.env.local` to the API origin and restart Vite.

Keep local environment files and credentials out of Git. Vite exposes `VITE_*` values in the browser bundle, so use those variables only for public configuration.

## Tests and production build

Run the backend suite from `backend/` with a **dedicated, disposable PostgreSQL instance**. The test role needs `CREATEDB` because the integration suite creates separate databases for individual tests.

```sh
TEST_DB_URL='postgresql://test_user:test_password@127.0.0.1:5433/postgres' npm test
```

Run `npm run build` from `frontend/` to generate the production site in `frontend/dist/`. Configure the frontend host to serve the React entry page for client-side routes. For same-origin hosting, forward `/api` requests to Express and strip the prefix except for `/api/auth/me`. For a separate API origin, set `VITE_API_BASE_URL` before building and set the backend’s `CORS_ORIGIN` to the frontend origin. Apply migrations on the intended database before starting the API with `npm start` from `backend/`.

## Project documentation

- [API reference](backend/API.md) for endpoints, roles, validation, and error responses.
- [Frontend notes](frontend/README.md) for routing, UI behavior, and proxy configuration.
- [Backend review](backend/REVIEW.md) for architecture, operational notes, and historical decisions.
- [Task tracker](tasks.md) for project scope and implementation history.
