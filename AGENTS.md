# CIVICLENS

## Technology Stack

- Frontend: React, TypeScript, Vite
- Backend: Node.js, Express, TypeScript
- Database: PostgreSQL with pg
- Testing: Jest and Supertest

## Architecture

- Separate frontend and backend directories.
- Use RESTful API conventions.
- Separate routes, controllers, and database queries.
- Use TypeScript throughout the application.
- Use Sequelize.

## Development Rules

- Inspect existing files before making changes.
- Follow existing naming conventions.
- Avoid unnecessary dependencies.
- Never hardcode credentials.
- Do not modify unrelated files.
- Do not execute destructive database operations without approval.

## Testing Requirements

- Add tests for new backend functionality.
- Test successful and invalid requests.
- Run relevant tests after implementing features.
- Never claim tests passed unless they were executed.

## Development Workflow

1. Read TASKS.md.
2. Identify the selected task.
3. Review its dependencies.
4. Explain the implementation approach.
5. Implement only the selected task.
6. Run verification commands.
7. Report changes and results.

## Definition of Done

A task is complete when:

- Acceptance criteria are satisfied.
- Relevant tests pass.
- TypeScript checks pass.
- No unrelated functionality was changed.