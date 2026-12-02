---
name: api-builder
description: Implement REST API endpoints in the CivicLens Node.js and Express.js backend using validation, PostgreSQL, and automated testing.
---

# API Builder

Use this skill when creating or modifying REST API endpoints.

## Workflow

1. Read AGENTS.md.
2. Review the relevant task in tasks.md.
3. Inspect existing routes and controllers.
4. Identify the HTTP method and endpoint.
5. Define the request and response formats.
6. Implement input validation.
7. Implement database operations.
8. Handle errors.
9. Add automated tests.
10. Run the relevant Jest and Supertest tests and check JavaScript syntax.
11. Report the results.

## Requirements

- Use plain JavaScript (.js), CommonJS, Express.js, and Sequelize with the existing PostgreSQL configuration.
- Preserve the backend stack and folder structure. A language, module-system, framework, ORM, or database configuration migration requires explicit user authorization.
- Do not expose internal error details.
- Do not modify unrelated endpoints.
- Do not introduce unnecessary dependencies.

## Completion Report

Include:

- Endpoint implemented.
- Files changed.
- Validation added.
- Tests executed.
- Test results.
- Remaining issues.
