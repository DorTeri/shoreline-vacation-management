# Architecture & Plan

This document was written **before** any code: it records the questions the brief leaves open,
the answers chosen, and the architecture that follows from them.

## 1. Open questions and the decisions taken

| # | Question the brief leaves open | Decision | Why |
|---|---|---|---|
| 1 | What is the "Common Event Framework"? | The npm package [`commoneventframework`](https://www.npmjs.com/package/commoneventframework): an AWS-Lambda style router driven by an OpenAPI `root.yaml` (`x-handler` / `x-inputParser`), with a codegen'd handler registry and a local dev server. | It is the only Node framework with that name; its README matches "Node.js, not Express". |
| 2 | Which requests block an overlap? | `PENDING` and `APPROVED`. `REJECTED` / `CANCELLED` free the dates. | A rejected or cancelled request is not an absence. |
| 3 | Is the overlap rule enforced in code or in the DB? | **Both.** Service checks give a clean error; a Postgres `EXCLUDE USING gist` constraint guarantees it under concurrency. | Two simultaneous submissions can both pass an app-level check. |
| 4 | "No requests in the past": relative to what? | `startDate >= today`, where *today* is computed in `APP_TIMEZONE` (default `Europe/Paris`). Starting today is allowed. | Dates are calendar dates (no time); "today" must not depend on the server's UTC offset. |
| 5 | What does "cancel" do? | Soft cancel: status becomes `CANCELLED`, row kept. | Keeps the audit trail; frees the dates. |
| 6 | Can an edit move a request into the past / onto another request? | No: edits re-run every creation rule (excluding the request itself from the overlap check). | Otherwise rule 2/3 could be bypassed by editing. |
| 7 | Can a decided request be re-decided? | No. Approve/Reject only from `PENDING`, done with a conditional `UPDATE … WHERE status='PENDING'`. | Two validators acting at once must not both win (409 for the loser). |
| 8 | Can validators submit requests? | No, roles are exclusive. | Keeps the role model as specified. |
| 9 | Can a requester read others' requests? | Not by id (404, no existence leak). They *do* see the team in the calendar, as required. | Least privilege. |
| 10 | Number of days? | Two numbers: calendar days (inclusive) and **working days** (Mon–Fri). Balance uses working days. | Weekends don't consume allowance. Public holidays are a known limitation. |
| 11 | Pagination model? | `page` (1-based) + `pageSize` (max 100), response `{ items, total, page, pageSize }`. | Simple and enough for this size. |
| 12 | Where does the JWT live? | `localStorage`, `Authorization: Bearer`. 8h expiry. | Simplest with the framework's response model; httpOnly cookie listed as a limitation. |
| 13 | CORS? | Frontend uses a **Vite proxy** (`/api` -> backend). | The CEF dev server answers preflight with `Allow-Headers: *`, which browsers do not accept for `Authorization`. |
| 14 | DB schema management? | TypeORM **migrations** (no `synchronize`), plus `db:create` and `db:seed` scripts. | Reproducible schema, holds the exclusion constraint. |

## 2. Backend architecture (`/backend`)

```
src/
  index.ts                 CEF entry: Lambda handler + local dev server
  root.yaml                OpenAPI routes: x-handler, x-inputParser, x-auth (route policy)
  generated/               HandlerRegistry.ts (cef-gen-handlers, committed)
  http/                    dispatcher: route policy, authentication, body/query parsing, error -> HTTP mapping
  handlers/                thin HTTP adapters: one parser (DTO) + one handler per route
  dto/                     zod schemas (request DTOs) + response mappers (entity -> DTO)
  domain/                  pure business rules, dates, errors, enums (no I/O, unit-tested)
  services/                use cases (auth, vacation requests, calendar, balance, notifications, users)
  events/                  in-process domain event bus + subscribers (audit trail, notifications)
  database/                data source, entities, migrations, create-db + seed scripts
  config/                  validated environment
  container.ts             composition root (manual dependency injection)
tests/
  unit/                    domain rules, dates, balance
  integration/             full pipeline through the CEF handler against a real Postgres test DB
```

**Request pipeline** (in `index.ts` → `http/dispatch.ts`):

1. `buildCommonEvent` → `getRouteConfig` (framework).
2. **Route policy** read from `root.yaml` (`x-auth: public | authenticated | VALIDATOR | REQUESTER`).
   *Fail-closed*: a route without `x-auth` needs authentication. A test asserts every route declares one.
3. **Authenticate** (JWT) → attach `auth` user to the event. 401 / 403.
4. **Input parser** (`x-inputParser`) validates the DTO with zod → 400 with field details.
5. **Handler** (`x-handler`) calls a service; services throw typed `DomainError`s.
6. **Error mapper** turns `DomainError` → `{ error: { code, message, details } }` + status; unknown errors → 500 without leaking internals.

**No Command pattern**: services expose plain methods (`create`, `approve`, …). Side effects (audit,
notifications) are decoupled with **domain events** published inside the same DB transaction, so a
failed notification write rolls back the whole operation.

**Business rules** live in `domain/vacationRules.ts` as pure functions (`assertValidRange`,
`assertNotInPast`, `assertEditable`, `assertRejectionComment`, `assertWithinBalance`), and are called by the
service. Overlap is checked by the service (query) **and** the DB constraint (mapped to the same 409).

### Data model

- `users`: id (uuid), email (unique), full_name, password_hash (bcrypt), role (`REQUESTER|VALIDATOR`), annual_allowance (int, default 25), created_at.
- `vacation_requests`: id, user_id → users, start_date (date), end_date (date), reason (nullable), status, reviewer_id (nullable), review_comment (nullable), reviewed_at, created_at, updated_at.
  `CHECK (end_date >= start_date)`, `EXCLUDE USING gist (user_id WITH =, daterange(start_date, end_date, '[]') WITH &&) WHERE (status IN ('PENDING','APPROVED'))`, indexes on (status), (user_id), (start_date, end_date).
- `request_history`: id, request_id, actor_id, action, from_status, to_status, comment, created_at.
- `notifications`: id, user_id, type, message, request_id, read_at, created_at.

### API (all under the backend root; frontend calls it through `/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /auth/login | public | Email + password → JWT + user |
| GET | /auth/me | authenticated | Current user |
| GET | /me/balance | REQUESTER | Allowance / used / pending / remaining (feature) |
| POST | /requests | REQUESTER | Create |
| GET | /requests/mine | REQUESTER | My requests (filter by status) |
| GET | /requests | VALIDATOR | All requests, filter status + user, paginated |
| GET | /requests/export | VALIDATOR | CSV export of the same filters (feature) |
| GET | /requests/:id | authenticated | Detail + history (owner or validator) |
| PUT | /requests/:id | REQUESTER | Edit own pending request |
| POST | /requests/:id/cancel | REQUESTER | Cancel own pending request |
| POST | /requests/:id/approve | VALIDATOR | Approve (optional comment) |
| POST | /requests/:id/reject | VALIDATOR | Reject (comment required) |
| GET | /requests/:id/conflicts | VALIDATOR | Teammates off during the same dates (feature) |
| GET | /calendar?from&to | authenticated | Pending + approved overlapping range (≤ 93 days) |
| GET | /users | VALIDATOR | Users list for the filter |
| GET | /notifications | authenticated | Latest notifications + unread count (feature) |
| POST | /notifications/:id/read, /notifications/read-all | authenticated | Mark read |

Specific paths (`/requests/mine`, `/requests/export`) are declared **before** `/requests/:id` because the
framework matches routes in declaration order.

## 3. Frontend architecture (`/frontend`)

Vue 3 + Vite + TypeScript, Vue Router, Pinia, Axios, shadcn-vue (Tailwind v4).

```
src/
  api/          axios instance (token + 401 interceptor) and one module per resource
  types/        API DTO types (mirrors backend DTOs)
  stores/       auth, notifications
  composables/  calendar grid builder, formatting
  router/       routes with meta { roles }, global guard: nothing reachable without login
  layouts/      AppLayout (nav by role, notification bell, user menu)
  views/        Login, MyRequests, Review (validator), Calendar, Forbidden/NotFound
  components/   ui/ (shadcn), requests/, calendar/, notifications/
```

Calendar is custom-built (month + week view): a pure `buildMonthGrid / buildWeekGrid` function
(unit-tested) feeds a presentational grid. Approved = solid green, Pending = dashed amber.
Clicking an entry opens a details dialog; validators get Approve / Reject buttons there.

## 4. My 5 features

1. **Leave balance**: annual allowance in working days, enforced server-side, shown live in the request form.
2. **Request history (audit trail)**: every transition stored with actor + comment, shown as a timeline.
3. **In-app notifications**: requesters hear about decisions, validators about new / edited / cancelled requests. Bell with unread count.
4. **Team conflict insight**: when reviewing, the validator sees who else is off on those dates; the calendar flags busy days.
5. **CSV export**: validators export the filtered request list (payroll / HR handoff).

## 5. Tests

- **Unit** (no DB): every business rule, date maths (working days, year split), balance.
- **Integration** (real Postgres DB `vacation_test`, through the real CEF handler): rules 1–6 end-to-end,
  auth (401/403), concurrent approval (409), DB exclusion constraint, route policy completeness, calendar range.
- **Frontend unit**: calendar grid builder.

## 6. Self-review of this plan (risks checked before coding)

- *Framework input parser is sync in the scaffold* → our dispatcher awaits both parser and handler.
- *Route order* → specific routes first (see API table note).
- *Dev server does not URL-decode query strings* → our query parser decodes.
- *esbuild drops decorator metadata* → explicit column types in every entity.
- *root.yaml discovery uses `process.argv[1]`* → dispatcher passes the yaml path explicitly on cold start, so tests and bundles behave the same.
- *Timezone drift on `date` columns* → `date` columns are kept as `YYYY-MM-DD` strings end-to-end, never `Date` objects.
