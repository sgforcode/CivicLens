# CivicLens

[![CivicLens CI/CD](https://github.com/sgforcode/CivicLens/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/sgforcode/CivicLens/actions/workflows/ci-cd.yml)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

## Project overview

CivicLens is a full-stack community issue tracker. When reports about problems like broken streetlights or inaccessible sidewalks are scattered across conversations, residents have a hard time seeing what has already been reported and whether anything has changed. CivicLens gives residents a shared, searchable record of local issues and gives administrators a workspace to review reports and update their status.

## Live application

[https://civiclens.crabdance.com/](https://civiclens.crabdance.com/)

## Features

- **Public issue browsing.** Search, sort, and filter reports by status and category. Open an issue to see its details and activity history.
- **Community voting.** Visitors can vote without an account on open and in-progress reports. Closed reports keep their vote totals.
- **Resident authentication and issue management.** Register, sign in, and submit reports. Residents can edit or delete their own reports from **My issues**.
- **Activity history.** Issue details show when a report was created, edited, or moved to a different status.
- **Admin moderation.** Administrators can manage the issue queue, update statuses, and delete inappropriate reports or regular accounts. Deleting an account preserves its reports, votes, and activity.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, React Router, Vite, JavaScript and JSX, CSS design tokens |
| Backend | Node.js, Express, CommonJS JavaScript |
| Database | PostgreSQL, Sequelize ORM and migrations |
| Testing | Jest, Supertest |
| Infrastructure and delivery | Docker, Docker Compose, Nginx, AWS EC2, GitHub Actions, systemd |

## System architecture

```mermaid
flowchart LR
    Browser["Browser"] -->|"HTTPS :443"| Host["Host Nginx on AWS EC2"]
    Host -->|"HTTP 127.0.0.1:8080"| Frontend["Docker frontend<br/>Nginx serves the React build"]
    Frontend -->|"/api requests · port 4001"| Backend["Express backend container"]
    Backend -->|"SQL · port 5432"| DB[("PostgreSQL container")]
    DB --- Volume[("Persistent Docker volume")]
```

The frontend container serves the React entry page for client-side routes and proxies API requests over the Compose network. It strips the `/api` prefix for Express routes, preserving `/api/auth/me` as defined by the session endpoint.

## Project structure

```text
.github/workflows/ci-cd.yml   Backend tests and frontend build
backend/
  app.js                     Express entry point
  config/                    Sequelize connection configuration
  src/                       Routes, controllers, middleware, and models
  migrations/                Schema changes and data backfills
  tests/                     Jest and Supertest tests
  .env.example               Backend configuration template
  Dockerfile                 API image and migration startup command
frontend/
  src/                       React pages, components, and styles
  .env.example               Vite configuration template
  Dockerfile                 Vite development image
  Dockerfile.prod            React build and Nginx runtime
  nginx.conf                 Static hosting and API routing inside Docker
docker-compose.yaml          Local development stack
docker-compose.prod.yaml     Production stack
```

## Local development

### Docker Compose (recommended)

Install Docker with the Compose plugin. From the repository root, create `backend/.env` from [the backend template](backend/.env.example) if it does not exist, then set `DB_PWD` and `JWT_KEY` to private local values.

```sh
test -f backend/.env || cp backend/.env.example backend/.env
# Set DB_PWD and JWT_KEY in backend/.env before starting.
docker compose --env-file backend/.env up --build -d
docker compose --env-file backend/.env ps
curl -fsS http://127.0.0.1:4001/
```

Open [http://localhost:5173](http://localhost:5173). The API health endpoint returns `{"status":"ok"}`. The backend container applies pending migrations before starting. PostgreSQL stores data in the named `postgres_data` volume.

### Manual setup

Use Node.js 24.18.0 and npm to match CI. Start a local PostgreSQL instance, create the `civiclens` database, and give your local database role permission to apply migrations. Set the connection details and `JWT_KEY` in `backend/.env`. Keep the template's `PORT=4001` for the commands below.

```sh
cd backend
npm ci
npm run migrate
npm run dev
```

In a second terminal, from the repository root:

```sh
cd frontend
npm ci
CIVICLENS_API_TARGET=http://127.0.0.1:4001 npm run dev
```

Open the URL Vite prints, typically [http://localhost:5173](http://localhost:5173).

## Environment configuration

Example `backend/.env` values for local development:

```dotenv
HOST=127.0.0.1
PORT=4001
CORS_ORIGIN=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=civiclens
DB_USER=postgres
DB_PWD=replace-with-your-local-postgres-password
JWT_KEY=replace-with-a-unique-random-signing-secret
SALT=12
```

- **Compose** reads `DB_PWD` through `--env-file backend/.env` and passes it to both the API and PostgreSQL. For an existing volume, use the database user's current password. PostgreSQL uses `POSTGRES_PASSWORD` to set the password at first initialization.
- **Manual PostgreSQL setup** supports `DB_URL` as an alternative to the individual connection fields, for example `postgresql://local_user:replace-with-local-password@127.0.0.1:5432/civiclens`. Compose supplies its own database host and clears `DB_URL`.
- **Authentication** requires a private `JWT_KEY`. `SALT` is the optional bcrypt cost and defaults to 12.
- **Frontend** uses same-origin `/api` by default. `CIVICLENS_API_TARGET` sets the Vite development proxy target. For a separate API origin, set the public `VITE_API_BASE_URL` before building and configure `CORS_ORIGIN` in the backend.
- **Production** uses separate secrets in the EC2 deployment environment. Production Compose sets `NODE_ENV=production`.

## Testing

The backend has **25 Jest and Supertest tests** covering migrations, API validation, authentication, permissions, concurrent voting, moderation, and activity history. CI provides disposable PostgreSQL. For local testing, use a dedicated PostgreSQL instance with a role that has `CREATEDB` permission. The integration suite creates a fresh database for each test that uses it.

From `backend/`, install dependencies and run the suite with your isolated test connection:

```sh
npm ci
TEST_DB_URL='postgresql://test_user:replace-with-test-password@127.0.0.1:5433/postgres' npm test
```

From `frontend/`, build the production assets:

```sh
npm ci
npm run build
```

Vite writes the production build to `frontend/dist/`.

## Production deployment

CivicLens runs on an Ubuntu AWS EC2 instance. An Elastic IP provides a stable public address for the domain. Host Nginx terminates HTTPS using a Let's Encrypt certificate and forwards requests to the frontend container through `127.0.0.1:8080`.

[Production Compose](docker-compose.prod.yaml) runs the frontend, API, and database. The frontend image builds React with Vite and serves it with Nginx. The API container runs Sequelize migrations, then starts Express with `node app.js`. PostgreSQL data persists in a named Docker volume across container updates. The production Compose configuration specifies restart policies and health checks for the API and database, with the frontend starting after the API is healthy.

## CI/CD

```mermaid
flowchart TD
    Push["Branch push or pull request to main"] --> CI["GitHub Actions<br/>Backend tests and frontend build"]
    CI -->|"Both checks pass"| Merge["Manual PR merge into protected main"]
    Merge --> Main["Latest commit on main"]
    Timer["EC2 systemd timer<br/>Approximately every five minutes"] --> Verify["Pull deployment checks CI for the exact main SHA"]
    Main --> Verify
    Verify -->|"CI succeeded for that SHA"| Backup["Back up PostgreSQL"]
    Verify -->|"CI pending or failed"| Skip["Skip deployment"]
    Backup --> Deploy["Build images and update Compose containers"]
    Deploy --> Health["Check deployment health"]
    Health -->|"Healthy"| Record["Record the deployed commit SHA"]
```

The [GitHub Actions workflow](.github/workflows/ci-cd.yml) runs on every branch push and on pull requests targeting `main`. The **Backend Tests** and **Frontend Build** checks must pass before a pull request is merged manually into protected `main`. The push to `main` triggers its own CI run.

Deployment is pull-based. A systemd timer on EC2 runs about every five minutes. The deployment script checks for successful CI on the exact `main` commit before deploying it. It backs up PostgreSQL, builds the Docker images, updates the containers, and checks deployment health before recording the successful SHA. The deployment script, systemd units, and host Nginx configuration are managed on EC2 outside this repository.

## Security

- Express verifies JWT bearer tokens and uses the current database role and issue ownership to authorize protected actions. Passwords are hashed with bcrypt.
- Database credentials and JWT signing secrets are supplied through private environment configuration. Only public settings belong in `VITE_*` variables.
- HTTPS terminates at host Nginx. The frontend's published port binds to loopback, and production Compose keeps the Express and PostgreSQL ports on the internal Docker network.
- PostgreSQL is backed up before deployment.

## Future improvements

- Automate rollback on failed deployments.
- Store database backups off-server and define a retention policy.
- Add monitoring, stronger health checks that exercise API and database readiness, and deployment failure notifications.

## Documentation

- [API reference](backend/API.md)
- [Frontend routing and design notes](frontend/README.md)
- [Backend review and operational notes](backend/REVIEW.md)
- [Task tracker and implementation history](tasks.md)


## 
