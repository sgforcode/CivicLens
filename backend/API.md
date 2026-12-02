# CivicLens API

Use the Express server origin as the base URL and each path exactly as listed. Send JSON with `Content-Type: application/json` when a route accepts a body. Success and error responses are JSON.

## Endpoints

| Method and path | Access | Request | Success |
|---|---|---|---|
| `GET /` | Public | — | `200 { status: "ok" }` |
| `POST /auth/register` | Public | `{ fullname, email, password }` | `200 { message, newUser, token }` |
| `POST /auth/login` | Public | `{ email, password }` | `200 { message, id, role, token }` |
| `GET /api/auth/me` | Signed-in user | — | `200 { id, role }` with `Cache-Control: no-store` |
| `PUT /auth/resetpassword` | Signed-in user | `{ currentPassword, newPassword, email? }` | `200 { message }` |
| `GET /issues` | Public | Optional `category` and `status` query filters | `200 { message, getAll: Issue[] }` |
| `GET /issues/:id` | Public | Issue ID | `200 { message, issue }` |
| `POST /issues` | Editor or admin | `{ title, description, category? }` | `201 { Message, newIssue }` |
| `PUT /issues/:id` | Owner with editor or admin role | One or more of `title`, `description`, and `category` | `200 { message, foundIssue }` |
| `POST /issues/:id/vote` | Public | Issue ID | `200 { message, issue }` |
| `PATCH /issues/:id/status` | Admin | `{ status }` | `200 { message, issue }` |
| `DELETE /issues/:id` | Editor who owns the issue, or any admin | Issue ID | `200 { message, deleteCount }` |
| `DELETE /users/:id` | Admin | User ID | `200 { message }` |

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
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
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

## Authentication and accounts

Send `Authorization: Bearer <token>` on protected requests. Tokens expire after 24 hours. The API looks up the current user and role on every protected request. Registration creates a viewer. The first successful password login promotes the viewer to editor. Editors and admins keep their roles on login. Admins are provisioned outside public registration.

Login returns `id` and `role` for ownership and permission controls. The signed token also carries the user ID in its `id` claim. The server verifies permissions for each action. Sign-out clears the token from client storage. The API has no sign-out endpoint. Password change requires the current password and applies to the signed-in account. The optional legacy `email` field is validated when supplied, and the token selects the account. Existing tokens remain valid until expiry after a password change. A deleted user's token is rejected immediately.

Registration requires a nonblank name of up to 100 characters, a valid email of up to 100 characters, and a password of at least eight characters. New passwords must fit bcrypt's 72-byte limit. Login requires an email and nonempty password. Email matching is case-sensitive. Password change requires both the current and replacement passwords.

## Issue validation and business rules

- All IDs are positive PostgreSQL 32-bit integers.
- Title and description are required for creation, with limits of 50 and 100 characters respectively. Category is optional and can be null. When supplied as text, it must be nonblank and at most 255 characters. Titles and descriptions are trimmed and preserve capitalization. Categories are trimmed and stored in lowercase. Field limits apply after normalization.
- Provide filters as single query values, for example `GET /issues?category=lighting&status=open`. Filters combine using AND. An empty result returns `getAll: []`.
- Creation sets `createdBy` from the signed-in user, `status` to `open`, and `votes` to zero. The owner edit accepts only the supported JSON fields. Client-supplied IDs, owner, timestamps, status, and vote totals are rejected on creation and edit.
- Any issue can receive repeated anonymous votes. Each accepted request adds one vote atomically. Refresh issue details for the current count if requests overlap.
- Admins can move any issue between `open`, `in_progress`, and `closed`. The creator may become null when a user is deleted. The issue and its votes remain available, and an admin can still moderate or delete it.
- The admin user deletion API accepts a known user ID. There is no user directory endpoint in the task scope.

## Error responses

| Status | Meaning |
|---|---|
| `400` | Invalid ID, filter, JSON, body field, status, or current password. |
| `401` | Protected request has a missing, malformed, invalid, or expired token, or the account no longer exists. The response includes `WWW-Authenticate: Bearer`. |
| `403` | The signed-in account lacks permission, or login credentials are incorrect. |
| `404` | Issue, user, or route not found. |
| `409` | Registration email already exists, or a conflicting write changed a record or related record during the request. Refresh current state before retrying. |
| `413` | Request body exceeds the 100 KB JSON limit. |
| `415` | The JSON request encoding or character set is unsupported. |
| `500` | Unexpected server error. The response contains a generic message. |
