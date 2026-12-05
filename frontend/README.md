# CivicLens frontend

CivicLens is a public issue register. Visitors browse and vote. Signing in enables reporting and owner actions. Administrators use the protected workspace at `/admin/issues` and `/admin/users` in the same application.

## Local development

Start the existing Express server with its database and JWT environment configured. Apply backend migrations before starting it. Then run the following from `frontend/`.

```sh
npm ci
npm run dev
npm run build
```

Vite proxies `/api` to `http://127.0.0.1:3000` by default. Set `CIVICLENS_API_TARGET` to override that target for development. The proxy strips the `/api` prefix for existing routes and preserves it for `/api/auth/me`.

In production, configure the same mapping on the gateway and serve the app entry page for non-API routes. For a separate API origin, set `VITE_API_BASE_URL` to the Express origin before building and configure the existing backend `CORS_ORIGIN` to match the frontend origin. Vite variables are public configuration.

## Design and integration decisions

- URL-backed filter cards preserve useful links and navigation history. PostgreSQL applies search, filters, sorting and paging, and returns counts for the complete relevant scope. The category menu uses the API's standard list and retains exact legacy values on existing reports.
- React Router separates the browse, issue, and form screens. Shared fetch, session state, CSS tokens, and form controls keep behavior consistent.
- Sign-in stores the bearer token. On reload, the read-only session endpoint verifies the token and returns the current ID, role, and display name. The server authorizes all writes.
- Owners can manage reports from My issues or the issue detail. Public report and activity data omit reporter identity. Issue routes retain numeric IDs and screens display formatted IDs such as CL-0042. Explicit issue deletion requires confirmation.
- Dirty issue forms use React Router's navigation blocker for internal links and browser history. Refresh and close use the browser's native confirmation where supported.
- Admin report queries use server-side search, filtering and paging. Issue details and status save together, with a revision check for stale edits. Use an administrator provisioned through the existing account process to open the workspace. Account deletion protects administrators, preserves all reports and clears their creator references.
- The existing CSS tokens use the audited Figma colors, spacing and shapes. Inter is served locally. On smaller widths, navigation wraps, metrics reflow, community guide panels stack, and admin tables keep their labeled columns in a keyboard-focusable scroll region.
- See the [API reference](../backend/API.md) for the contracts and the [task tracker](../tasks.md) for the MVP scope.
