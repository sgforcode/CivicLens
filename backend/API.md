# CivicLens API

Use the Express server origin as the base URL and each path exactly as listed. Send JSON with `Content-Type: application/json` when a route accepts a body. Success and error responses are JSON.

## Database setup

From `backend/`, run `npm run migrate` against the database and environment configured for the API, then start or restart the API. The migration `20261204000000-create-issue-activity.js` adds the history table and backfills a creation event from each existing issue's stored timestamp. The API checks that the activity schema is available before listening.

## Endpoints

| Method and path | Access | Request | Success |
|---|---|---|---|
| `GET /` | Public | — | `200 { status: "ok" }` |
| `POST /auth/register` | Public | `{ fullname, email, password }` | `200 { message, newUser, token }` |
| `POST /auth/login` | Public | `{ email, password }` | `200 { message, id, role, token }` |
| `GET /api/auth/me` | Signed-in user | — | `200 { id, role, fullname }` with `Cache-Control: no-store` |
| `PUT /auth/resetpassword` | Signed-in user | `{ currentPassword, newPassword, email? }` | `200 { message }` |
| `GET /issue-categories` | Public | — | `200 { categories: string[] }` |
| `GET /issues` | Public, with optional bearer for ownership | Optional `search`, `status`, `category`, `sort`, `page`, `limit`, `scope=mine`, `includeTotals` | `200 { message, getAll: Issue[], total, totals?, categories, page, limit }` |
| `GET /issues/:id` | Public, with optional bearer for ownership | Issue ID | `200 { message, issue, activity }` |
| `POST /issues` | Editor or admin | `{ title, description, category? }` | `201 { Message, newIssue }` |
| `PUT /issues/:id` | Owner with editor or admin role | One or more of `title`, `description`, and `category` | `200 { message, foundIssue }` |
| `POST /issues/:id/vote` | Public, open or in-progress issue | Issue ID | `200 { message, issue }` |
| `PATCH /issues/:id/status` | Admin | `{ status }` | `200 { message, issue }` |
| `DELETE /issues/:id` | Editor who owns the issue, or any admin | Issue ID | `200 { message, deleteCount }` |
| `GET /admin/issues` | Admin | Optional `search`, `status`, `category`, `sort`, `page`, `limit`, `includeTotals` | `200 { issues, total, page, limit, totals?, categories }` |
| `GET /admin/issues/:id` | Admin | Issue ID | `200 { issue }` |
| `PUT /admin/issues/:id` | Admin | One or more of `title`, `description`, `category`, `status` and optional `expectedUpdatedAt` | `200 { issue }` |
| `GET /admin/users` | Admin | Optional `search`, `role`, `sort`, `page`, `limit`, `includeTotals` | `200 { users, total, page, limit, totals? }` |
| `DELETE /users/:id` | Admin deleting a viewer or editor | User ID | `200 { message }` |

`newIssue`, `foundIssue`, and `deleteCount` are issue objects. The uppercase `Message` on issue creation and the object returned as `deleteCount` preserve existing client contracts.

### Response types

```ts
type Role = 'viewer' | 'editor' | 'admin';
type Status = 'open' | 'in_progress' | 'closed';

interface Issue {
  id: number;
  title: string;
  description: string;
  category: string | null;
  status: Status;
  votes: number;
  createdAt: string;
  updatedAt: string;
  isOwner?: boolean;
}

interface IssueActivity {
  id: number;
  type: 'created' | 'details_updated' | 'status_changed';
  fromStatus: Status | null;
  toStatus: Status | null;
  createdAt: string;
}

interface PublicUser {
  id: number;
  fullname: string;
  email: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

interface ApiError {
  message: string;
}
```

Timestamps are ISO 8601 strings. Use the status code to handle errors and the `message` string for display.

The three list endpoints include grouped `totals` by default. If the client already has totals for the current search and filter scope, send `includeTotals=false` to omit the property and skip the grouped database query. The filtered `total` remains available for pagination. The parameter accepts a single `true` or `false` value.

## Authentication and accounts

Send `Authorization: Bearer <token>` on protected requests. Tokens expire after 24 hours. The API looks up the current user and role on every protected request. Registration creates a viewer. The first successful password login promotes the viewer to editor. Editors and admins keep their roles on login. Admins are provisioned outside public registration.

Login returns `id` and `role` for ownership and permission controls. The signed token also carries the user ID in its `id` claim. The server verifies permissions for each action. Sign-out clears the token from client storage. The API has no sign-out endpoint. Password change requires the current password and applies to the signed-in account. The optional legacy `email` field is validated when supplied, and the token selects the account. Existing tokens remain valid until expiry after a password change. A deleted user's token is rejected immediately.

Registration requires a nonblank name of up to 100 characters, a valid email of up to 100 characters, and a password of at least eight characters. New passwords must fit bcrypt's 72-byte limit. Login requires an email and nonempty password. Email matching is case-sensitive. Password change requires both the current and replacement passwords.

## Issue validation and business rules

- All IDs are positive PostgreSQL 32-bit integers.
- Title and description are required for creation, with limits of 50 and 100 characters respectively. Titles and descriptions are trimmed and preserve capitalization. Category is optional and can be null. New or changed category text must resolve to an option returned by `GET /issue-categories` after trimming and lowercasing. Existing nonstandard category text can be supplied unchanged on an edit and remains filterable.
- Provide filters as single query values, for example `GET /issues?category=lighting&status=open`. Filters combine using AND. The `uncategorized` filter matches issues with no selected category and issues explicitly assigned that category. Search matches literal case-insensitive substrings in the title and description. Sort values are `newest` (default), `oldest`, and `most_voted`. An empty result returns `getAll: []`.
- Supply `page` or `limit` to paginate. The first page is 1, the default page size is 5, and the maximum size is 100. Existing requests that omit both parameters return all matches with `limit: null`. The top-level `total` includes all active filters. The `totals` object counts `all`, `open`, `in_progress`, and `closed` across the matching scope before applying the selected status. The `categories` list includes the standard catalogue and stored historical categories.
- Public issue payloads exclude reporter identity. Public reads with a verified bearer token add the per-caller boolean `isOwner`. `scope=mine` requires a bearer token and returns only that caller's reports. List and detail responses use `Cache-Control: private, no-store` and `Vary: Authorization`. Anonymous votes never include ownership.
- The issue detail response includes newest-first `activity`. Issue creation, detail changes, and status changes create events in the same transaction as the write. Votes and saves with unchanged fields create no events. Existing issues receive a creation event from their stored creation timestamp. Status transition events include previous and resulting status. Events expose no actor identity.
- Creation sets `createdBy` from the signed-in user, `status` to `open`, and `votes` to zero. The owner edit accepts only the supported JSON fields. Client-supplied IDs, owner, timestamps, status, and vote totals are rejected on creation and edit.
- Open and in-progress issues can receive repeated anonymous votes. Each accepted request adds one vote atomically. Closed issues return `409` and retain their vote count. Reopening an issue restores voting.
- Admins can move any issue between `open`, `in_progress`, and `closed`. The creator may become null when a user is deleted. The issue and its votes remain available, and an admin can still moderate or delete it.
- Admins can delete eligible regular accounts. Every admin account is protected, including the caller. A deleted account can no longer authenticate. Its reports, activity and vote counts remain, with `createdBy` cleared by the database. Permanent report deletion also deletes its activity.

## Admin queries and updates

Admin routes require a verified bearer session and current database admin role. Responses from the `/admin` prefix use `Cache-Control: no-store`.

- The issue list searches title, description, and reporter name. Search is a case-insensitive literal substring, up to 100 characters. Status and category filters combine with the search. Sort values are `newest` (default), `oldest`, and `most_voted`. An ID tie-breaker makes ordering deterministic.
- Issue rows and details contain the public issue fields plus `createdBy` and `reporterName`, which may be null after account deletion. Issue totals contain `all`, `open`, `in_progress`, and `closed`. The list returns the standard catalogue and stored historical categories.
- The user directory searches name and email and filters by `viewer`, `editor`, or `admin`. It returns `id`, `fullname`, `email`, `role`, `createdAt`, and `reportCount` for each account. Account totals contain `all`, `viewer`, `editor`, and `admin`. Sort values are `name_asc` (default), `name_desc`, `newest`, and `oldest`.
- The lists use a one-based page number. Issue lists default to five records per page and user lists to twenty. The maximum limit is 100. The top-level `total` includes all active filters. The `totals` object applies search and category on issues and search on accounts, with the active status or role excluded.
- The admin edit applies all supplied fields in one database transaction. Pass the exact previously returned `updatedAt` timestamp as `expectedUpdatedAt` to detect stale drafts. A mismatch returns `409` and leaves saved fields unchanged. Public owner editing and the direct admin status endpoint retain their existing contracts. Use the existing issue deletion route for explicit report removal.

## Error responses

| Status | Meaning |
|---|---|
| `400` | Invalid ID, filter, JSON, body field, status, or current password. |
| `401` | Protected request has a missing, malformed, invalid, or expired token, or the account no longer exists. The response includes `WWW-Authenticate: Bearer`. |
| `403` | The signed-in account lacks permission, or login credentials are incorrect. |
| `404` | Issue, user, or route not found. |
| `409` | Registration email already exists, an issue is closed for voting, or a conflicting write changed a record or related record during the request. Refresh current state before retrying. |
| `413` | Request body exceeds the 100 KB JSON limit. |
| `415` | The JSON request encoding or character set is unsupported. |
| `500` | Unexpected server error. The response contains a generic message. |
