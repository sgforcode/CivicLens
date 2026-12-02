# CIVICLENS

## Technology Stack

- Frontend: React, Vite, JavaScript and JSX, CSS, React Router
- Backend: Node.js, Express.js, plain JavaScript (CommonJS), Sequelize ORM
- Database: PostgreSQL with pg
- Testing: Jest and Supertest

## Architecture

- Separate frontend and backend directories.
- Use RESTful API conventions.
- Separate routes, controllers, and database queries.
- Use JavaScript and JSX for frontend code and plain JavaScript (.js) with CommonJS for backend code.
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

1. Read tasks.md.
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
- JavaScript syntax checks pass for backend changes, and the production build passes for frontend changes.
- No unrelated functionality was changed.

## Technology Stack and Architectural Constraints

The CivicLens backend uses Node.js, Express.js, plain JavaScript with CommonJS, and Sequelize ORM.

- Preserve the existing technology stack, module system, database configuration, folder structure, and coding conventions.
- Use JavaScript (.js) for all backend implementation.
- A backend language or module-system migration requires explicit user authorization.
- Do not introduce NestJS, Fastify, Prisma, or alternative frameworks and ORMs without explicit user approval.
- Extend the existing architecture rather than replacing it.
- Prefer straightforward, readable implementations over unnecessary abstractions.
- Obtain explicit user approval before introducing major dependencies, changing the technology stack, or making significant architectural changes.
- Skills and agent instructions must respect these project-specific constraints.
- Autonomy applies to implementation decisions within the approved architecture, not to replacing the architecture itself.
