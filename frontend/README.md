# CivicLens frontend

CivicLens is a public issue register. Visitors browse and vote. Signing in enables reporting and owner actions. The application uses the same navigation for every account and leaves administrative operations to the existing backend API.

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

- An issue register with URL-backed filters preserves useful links and navigation history. Categories are derived from public issue records. The API owns status, validation, voting and persistence.
- React Router separates the browse, issue, and form screens. Shared fetch, session state, CSS tokens, and form controls keep behavior consistent.
- Sign-in stores the bearer token. On reload, the read-only session endpoint verifies the token and returns the current ID and role. The server authorizes all writes.
- Owner actions appear on issue detail. Deletion requires confirmation. Write requests are never automatically retried.
- See the [API reference](../backend/API.md) for the contracts and the [task tracker](../tasks.md) for the MVP scope.
