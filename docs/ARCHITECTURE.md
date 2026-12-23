# Architecture & Plan

This document was written **before** any code: it records the questions the brief leaves open,
the answers chosen, and the architecture that follows from them. It has been kept up to date since;
section 7 lists what changed after the first version, and why.

## 1. Open questions and the decisions taken

| # | Question the brief leaves open | Decision | Why |
|---|---|---|---|
| 1 | What is the "Common Event Framework"? | The npm package [`commoneventframework`](https://www.npmjs.com/package/commoneventframework): an AWS-Lambda style router driven by an OpenAPI `root.yaml` (`x-handler` / `x-inputParser`), with a codegen'd handler registry and a local dev server. | It is the only Node framework with that name; its README matches "Node.js, not Express". |
| 2 | Which requests block an overlap? | `PENDING` and `APPROVED`. `REJECTED` / `CANCELLED` free the dates. | A rejected or cancelled request is not an absence. |
| 3 | Is the overlap rule enforced in code or in the DB? | **Both.** Service checks give a clean error; a Postgres `EXCLUDE USING gist` constraint guarantees it under concurrency. | Two simultaneous submissions can both pass an app-level check. |
| 4 | "No requests in the past": relative to what? | `startDate >= today`, where *today* is computed in `APP_TIMEZONE` (default `Europe/Paris`). Starting today is allowed. | Dates are calendar dates (no time); "today" must not depend on the server's UTC offset. |
| 5 | What does "cancel" do? | Soft cancel: status becomes `CANCELLED`, row kept. | Keeps the audit trail; frees the dates. |
| 6 | Can an edit move a request into the past / onto another request? | No: edits re-run every creation rule (excluding the request itself from the overlap check). | Otherwise rule 2/3 could be bypassed by editing. |
| 7 | Can a decided request be re-decided? | No. Approve/Reject only from `PENDING`. The review locks the request row (`SELECT … FOR UPDATE`) and re-checks the status. | Two validators acting at once must not both win (409 for the loser). |
| 8 | Can validators submit requests? | No, roles are exclusive. | Keeps the role model as specified. |
| 9 | Can a requester read others' requests? | Not by id (404, no existence leak). They *do* see the team in the calendar, as required. | Least privilege. |
| 10 | Number of days? | Two numbers: calendar days (inclusive) and **working days** (Mon–Fri). Balance uses working days. | Weekends don't consume allowance. Public holidays were added later (section 9). |
| 11 | Pagination model? | `page` (1-based) + `pageSize` (max 100), response `{ items, total, page, pageSize }`. | Simple and enough for this size. |
| 12 | Where does the JWT live? | `localStorage`, `Authorization: Bearer`. 8h expiry. | Simplest with the framework's response model; httpOnly cookie listed as a limitation. |
| 13 | CORS? | Frontend uses a **Vite proxy** (`/api` -> backend). | The CEF dev server answers preflight with `Allow-Headers: *`, which browsers do not accept for `Authorization`. |
| 14 | DB schema management? | TypeORM **migrations** (no `synchronize`), plus `db:create` and `db:seed` scripts. | Reproducible schema, holds the exclusion constraint. |

## 2. Backend architecture (`/backend`)

```
src/
  index.ts                 CEF entry: Lambda handler + local dev server (runs startup.ts first)
  startup.ts               local start: create DB, migrate, seed an empty DB, import missing holidays
  root.yaml                OpenAPI routes: x-handler, x-inputParser, x-auth (route policy)
  generated/               HandlerRegistry.ts (cef-gen-handlers, committed)
  http/                    dispatcher: route policy, authentication, body/query parsing, error -> HTTP mapping
  handlers/                thin HTTP adapters: one parser (DTO) + one handler per route
  dto/                     zod schemas (request DTOs) + response mappers (entity -> DTO)
  domain/                  pure business rules, dates, errors, enums (no I/O, unit-tested)
  services/                use cases (auth, vacation requests, calendar, balance, notifications, users, employees,
                           stats, holidays) + holidayProvider.ts (the official API client)
  events/                  in-process domain event bus + subscribers (audit trail, notifications)
  database/                data source, entities, migrations, create-db, seed and sync-holidays scripts
  config/                  validated environment
  container.ts             composition root (manual dependency injection)
tests/
  unit/                    domain rules, dates, holidays, balance
  fixtures/                real public holidays 2026-2028, recorded from the official API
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
`assertNotInPast`, `assertNotStarted`, `assertEditableByOwner`, `assertRejectionComment`, `assertWithinBalance`,
plus the role checks `assertCanSubmit`, `assertCanReview`, `assertCanSeeTeamRequests`, and for employee management
`assertCanManageEmployees`, `assertManageableEmployee`, `assertAllowanceCoversReserved`, `assertNoPendingRequests`),
and are called by the service. Overlap is checked by the service (query) **and** the DB constraint (mapped to the same 409).

### Data model

- `users`: id (uuid), email (unique ignoring case: index on `lower(email)`), full_name, password_hash (bcrypt), role (`REQUESTER|VALIDATOR`), annual_allowance (int ≥ 0, default 25), is_active (bool, default true; added by migration `EmployeeStatus`), created_at.
- `vacation_requests`: id, user_id → users, start_date (date), end_date (date), reason (nullable), status, reviewer_id (nullable), review_comment (nullable), reviewed_at, created_at, updated_at.
  `CHECK (end_date >= start_date)`, `EXCLUDE USING gist (user_id WITH =, daterange(start_date, end_date, '[]') WITH &&) WHERE (status IN ('PENDING','APPROVED'))`, a `CHECK` that a rejection has a comment, btree indexes on (status), (user_id), (start_date, end_date).
  `created_at` / `updated_at` default to `clock_timestamp()`.
- `request_history`: id, request_id, actor_id, action, from_status, to_status, comment, created_at. `CHECK`s keep action and statuses to the known values.
- `notifications`: id, user_id, type, message, request_id, read_at, created_at. `CHECK` on type.
- `public_holidays`: date (PK), name (`CHECK` not blank). Migration `PublicHolidays`.
- `public_holiday_years`: year (PK, 2000-2099), holiday_count, synced_at. A year listed here is imported; a year
  missing is unknown, which is never read as "no holidays".

### API (all under the backend root; frontend calls it through `/api`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /health | public | Liveness + database check (200 or 503) |
| POST | /auth/login | public | Email + password → JWT + user |
| GET | /auth/me | authenticated | Current user |
| GET | /me/balance | REQUESTER | Allowance / used / pending / remaining (feature) |
| POST | /requests | REQUESTER | Create |
| GET | /requests/mine | REQUESTER | My requests (filter by status) |
| GET | /requests | VALIDATOR | All requests, filter status + user, sort (`sort=createdAt\|startDate\|employee\|status`, `order=asc\|desc`), paginated |
| GET | /requests/export | VALIDATOR | CSV export of the same filters (feature) |
| GET | /requests/preview?startDate&endDate&excludeId | REQUESTER | Day breakdown for the form: calendar, weekend, holidays, deducted, left per year (feature) |
| GET | /requests/:id | authenticated | Detail + history (owner or validator) |
| PUT | /requests/:id | REQUESTER | Edit own pending request |
| POST | /requests/:id/cancel | REQUESTER | Cancel own pending request |
| POST | /requests/:id/approve | VALIDATOR | Approve (optional comment) |
| POST | /requests/:id/reject | VALIDATOR | Reject (comment required) |
| GET | /requests/:id/conflicts | VALIDATOR | Teammates off during the same dates (feature) |
| GET | /calendar?from&to | authenticated | Pending + approved overlapping range (≤ 93 days), the range's public holidays, years without holiday data |
| GET | /stats/overview?year | VALIDATOR | Team overview: pending count, who is off today, working days per month and per person (feature) |
| GET | /users | VALIDATOR | Users list for the filter |
| GET | /employees | VALIDATOR | Requester accounts, active and inactive (feature) |
| POST | /employees | VALIDATOR | Create a requester: name, email, initial password, allowance (feature) |
| PUT | /employees/:id | VALIDATOR | Edit a requester's name, email and allowance (feature) |
| POST | /employees/:id/deactivate, /employees/:id/reactivate | VALIDATOR | Soft deactivation and reactivation (feature) |
| GET | /notifications | authenticated | Latest notifications + unread count (feature) |
| POST | /notifications/:id/read, /notifications/read-all | authenticated | Mark read |

Specific paths (`/requests/mine`, `/requests/preview`, `/requests/export`) are declared **before** `/requests/:id` because the
framework matches routes in declaration order.

## 3. Frontend architecture (`/frontend`)

Vue 3 + Vite + TypeScript, Vue Router, Pinia, Axios, shadcn-vue (Tailwind v4).

```
src/
  api/          axios instance (token + 401 interceptor) and one module per resource
  types/        API DTO types and enum constants (mirror backend DTOs)
  stores/       auth, notifications
  composables/  useAsyncData (loading / error / stale responses), useDeepLinkDialog
  lib/          pure helpers: calendar grid, dates, URL query parsing, form validation, status styles
  router/       routes with meta { roles }, global guard: nothing reachable without login
  layouts/      AppLayout (nav by role, notification bell, user menu)
  views/        Login, MyRequests, Review and Employees (validator), Calendar, NotFound
  components/   ui/ (shadcn), requests/, calendar/, employees/, notifications/
```

Calendar is custom-built (month + week view): a pure `buildMonthGrid / buildWeekGrid` function
(unit-tested) feeds a presentational grid. Approved = solid green, Pending = dashed amber.
Clicking an entry opens a details dialog; validators get Approve / Reject buttons there.

## 4. My features

1. **Leave balance**: annual allowance in working days, enforced server-side, shown live in the request form.
2. **Request history (audit trail)**: every transition stored with actor + comment, shown as a timeline.
3. **In-app notifications**: requesters hear about decisions, validators about new / edited / cancelled requests. Bell with unread count.
4. **Team conflict insight**: when reviewing, the validator sees who else is off on those dates; the calendar flags busy days.
5. **CSV export**: validators export the filtered request list (payroll / HR handoff).
6. **Employee management**: validators create and edit requester accounts, set each one's yearly
   allowance and deactivate or reactivate them. See section 8.
7. **Public holidays** (added last): metropolitan France's holidays from the official API are not deducted.
   See section 9.

## 5. Tests

- **Unit** (no DB): every business rule, date maths (working days, year split), balance.
- **Integration** (real Postgres DB `vacation_management_test`, through the real CEF handler, on a fixed clock):
  rules 1–6 end-to-end, auth (401/403, deleted user, bad claims), permissions per role, concurrent approval (409),
  a review racing the owner's cancel or edit, concurrent startup, the built bundle against a populated database,
  the framework's `/doc` page, DB constraints, unknown fields, date bounds, pagination order, sorting (each column, both directions, stable
  pages, unknown values refused), export limit, calendar range.
- **Frontend**: router guard, auth store, notifications store, form rules, URL query parsing, sorting, `useAsyncData`,
  review actions, sortable header, employee form and page, calendar grid.

## 6. Self-review of this plan (risks checked before coding)

- *Framework input parser is sync in the scaffold* → our dispatcher awaits both parser and handler.
- *Route order* → specific routes first (see API table note).
- *Dev server does not URL-decode query strings* → our query parser decodes.
- *esbuild drops decorator metadata* → explicit column types in every entity.
- *root.yaml discovery uses `process.argv[1]`* → dispatcher passes the yaml path explicitly on cold start, so tests and bundles behave the same.
- *Timezone drift on `date` columns* → `date` columns are kept as `YYYY-MM-DD` strings end-to-end, never `Date` objects.

## 7. Changes after the first version

Made after a review of the finished app, grouped into commits by area.

- **Working days in constant time.** Counting day by day made a request spanning centuries take seconds. It is now
  full weeks × 5 plus at most six days. Dates must fall between 2000 and 2099. That is a technical input bound,
  not a vacation length limit.
- **The user behind a token is loaded on each call.** A deleted user's token is refused, and the role comes from
  the database. Token claims are validated with zod.
- **Strict request bodies.** Unknown fields are a 400. Emails are trimmed and lowercased, and unique ignoring case.
- **Stable pagination.** Lists sort by a unique tie-breaker (`id`), so pages never repeat or skip rows.
- **Sorting without SQL injection.** The review list's `sort` is one of four fixed values, each mapped to a fixed
  ORDER BY in the service. Status sorts in workflow order (pending, approved, rejected, cancelled), not alphabetically.
- **CSV export is refused above 5,000 rows** (`422 EXPORT_TOO_LARGE`) instead of being cut silently, and it
  goes through the framework's `Response` so CORS headers apply.
- **Roles are checked in every service use case**, not only by the route policy.
- **Pending requests that have started** can be cancelled by their owner but not edited. Validators can still
  decide them.
- **The overlap query is shared** (`database/queries.ts`) by the overlap rule, balance, calendar and conflicts.
  The GiST range index was replaced by a btree on `(start_date, end_date)`, which matches those queries.
  The exclusion constraint keeps its own GiST index.
- **Typed constants** for error codes, event types, roles, statuses, history actions and notification types,
  and no unsafe casts in the application code.
- **`GET /health`**, ESLint, Prettier, EditorConfig, `.nvmrc` and a GitHub Actions workflow (PostgreSQL that ships
  with the runner, no Docker).
- **Frontend**: loading, error and empty states with Retry everywhere data is loaded; stale responses ignored;
  network errors no longer sign the user out; invalid URL parameters fall back to defaults; an accessible
  dialog to confirm cancellation; mobile layouts; demo accounts left out of production builds.

## 8. Employee management (sixth feature)

Added after the review, without new layers: one service (`EmployeeService`), one DTO module, one handler module,
one migration, and the existing route policy, error mapping, balance logic and row lock.

- **Who**: validators only, checked by `x-auth: VALIDATOR` and again in the service. Only requester accounts can be
  created or changed; a validator target is a 403. There is no admin role.
- **Allowance**: one value per employee, used for every year by the existing balance logic. A change applies to the
  current and later years at once; past years are recomputed with it too, since no per-year history is kept. The new
  value must cover the pending and approved working days of the current year and every later year
  (`422 ALLOWANCE_BELOW_RESERVED`); past years do not block a change.
- **Concurrency**: updates and deactivation lock the user row (`SELECT … FOR NO KEY UPDATE`), the lock every vacation
  request write already takes (not `FOR UPDATE`: that one blocks the `FOR KEY SHARE` a notification insert takes on the
  same row, which deadlocked a review against the owner's cancel or edit). A request and an allowance cut, or a request and a deactivation, are therefore serialized, and
  the request service checks `is_active` again under that lock.
- **Deactivation is soft** (`users.is_active = false`): requests, history, approved vacations and notifications stay.
  Login answers `401 ACCOUNT_INACTIVE` (only after a correct password), and existing tokens are refused because
  `AuthService.authenticate` loads the user on every call. Deactivation is refused while requests are pending
  (`409 PENDING_REQUESTS_EXIST`); nothing is cancelled or rejected automatically.
- **Emails** are normalised like the login DTO (trimmed, lower-case). The unique index on `lower(email)` backs the
  service check, and its violation is translated to the same `409 EMAIL_TAKEN`.

## 9. Public holidays (seventh feature)

Added as an extension of the existing day count, not as a second system.

- **Source**: `https://calendrier.api.gouv.fr/jours-feries/metropole/{year}.json` (French government, no key). The
  zone is the constant `HOLIDAY_ZONE = "metropole"`, matching `APP_TIMEZONE` Europe/Paris. One calendar for the team.
- **Counting**: `domain/dates.ts` `workingDays(start, end, holidays)` = weekdays in constant time, minus the sorted
  holidays inside the range that fall on a weekday (binary search to the first one, so the cost is the number of
  holidays in the range). A weekend holiday is never subtracted twice. `HolidayCalendar` (`domain/holidays.ts`)
  wraps the holidays of the years involved and the set of imported years: it throws `HolidaysUnavailableError`
  (503 `HOLIDAYS_UNAVAILABLE`, naming the years) when a needed year is missing, and has a `…OrNull` variant for lists.
- **Where it applies**: every count goes through `HolidayService.calendar()` (one query pair per call: the synced years
  first, then the holidays, so a first import is never seen half-done; read inside the
  write's transaction when there is one): the balance rule on create and edit (still under the user row lock), the
  balance and its months, an allowance change, the overview, request DTOs (lists, detail, CSV), the calendar and the
  submission notification. No day count is stored, so a re-import updates every derived value at once.
- **Sync** (`HolidayService.sync`): fetch each year (5 s timeout, injectable `fetch`), validate with zod (dates of that
  year, names 1-100 characters, 1-30 entries), then in one transaction under an advisory lock: delete that year's rows,
  insert the new ones, upsert `public_holiday_years`. A failure or invalid answer writes nothing; a 404 is reported as
  "not covered". Unchanged data is not rewritten.
- **Startup** (`startup.ts`, local only): `ensureDatabase` (tolerates another process creating it at the same moment) →
  under a session advisory lock: migrations → `seedIfEmpty` (only when the `users` table is empty; never when
  `NODE_ENV=production`) → import this year and next year if missing → listen. `npm run db:seed` keeps its reset
  behaviour for whoever asks for it explicitly. The reusable functions live in `database/demoData.ts` and
  `database/ensureDatabase.ts`; `database/scripts/*.ts` are command-line entry points that nothing imports, so the
  `cef-build` bundle never contains (and never runs) them.
- **AWS Lambda**: the exported `handler` never runs startup work, so a cold start never runs migrations or waits for
  the holiday API. Deploying means running `npm run db:migrate` and `npm run db:sync-holidays` once against the
  production database (from CI or a one-off task), and again each year (or before the next year's requests open).
- **Tests**: the container's holiday client refuses any network call. Fixtures recorded from the real API are loaded
  through the normal sync code with a fake `fetch`, which also simulates outages, timeouts, HTTP errors, invalid
  bodies and 404 years.
- **Storage** (migration `1766700000000-PublicHolidays`): `public_holidays (date PK, name)`, so a day can't be stored
  twice, and `public_holiday_years (year PK, holiday_count, synced_at)`, the years that were imported. This is how
  "no data for 2029" differs from "2029 has no holidays".
- **Sync command**: `npm run db:sync-holidays [-- 2025 2026]` (default: this year and next year; 2000-2099). It prints
  one line per year and exits with code 1 if a year was not imported. Running it again changes nothing (no
  duplicates); a correction from the provider replaces that year as a whole.
- **Years without data**: `HolidayCalendar` throws `HolidaysUnavailableError` (503 `HOLIDAYS_UNAVAILABLE`, naming the
  years and the command that imports them) for anything that must count days in a missing year: create, edit, the
  form's preview, a balance, the overview, an allowance change. Lists, the calendar and the CSV use the `…OrNull`
  variant: a request in such a year shows "–" as its day count, and the calendar says that year is not imported.
- **Effect on existing requests**: day counts are derived, never stored. A first import lowers the days of existing
  requests that contain a weekday holiday, and their balances with them; dates, statuses and history do not change.
  A later correction of a year moves every request and balance of that year. An approved request is not re-checked
  against the allowance: if a correction adds a holiday the balance only goes up; if one is removed a balance can go
  below zero, shown as 0 left, and the validator sees it.

## 10. Concurrency and locking

- **Employee row** (`users`, `SELECT … FOR NO KEY UPDATE`, `VacationRequestService.lockUser` and
  `EmployeeService.lockEmployee`): taken first by everything that changes one employee's requests or allowance:
  create, edit and cancel by the owner, an allowance change and a deactivation by a validator. They run one at a time
  per employee, so the overlap and balance checks never read stale data, and `is_active` is checked again under it.
- **Request row** (`vacation_requests`, `SELECT … FOR UPDATE`): an approval or rejection locks only the request it
  decides, then re-checks that it is still pending, so the second of two validators gets `409 NOT_PENDING`. Edit and
  cancel take it too, after the employee row.
- **Why `FOR NO KEY UPDATE` on the employee row.** A review inserts a history row and a notification that reference
  the owner; each foreign key check takes `FOR KEY SHARE` on the owner's `users` row. `FOR UPDATE` conflicts with
  `FOR KEY SHARE`, `FOR NO KEY UPDATE` does not. With `FOR UPDATE`, a review (holding the request row, waiting for the
  key-share lock) and the owner's cancel or edit (holding the user row, waiting for the request row) waited for each
  other: PostgreSQL broke the deadlock by aborting one, answered as a 500. `FOR NO KEY UPDATE` still conflicts with
  itself, so the per-employee serialization is unchanged.
- **Tests**: `tests/integration/concurrency.test.ts` sends approve or reject against cancel or edit at the same
  moment, 15 times per pair. Every outcome is one of the two serial orders (an edit then an approval can both
  succeed), with exactly the history rows and notifications of what succeeded. Other tests cover two submissions,
  two validators, an allowance cut or a deactivation against a submission, and two startups on a new database.
- **Last resort**: a deadlock (40P01) or serialization failure (40001), if one still happens, is answered as
  `409 CONCURRENT_UPDATE` ("try again"); the transaction wrote nothing. There is no automatic retry.
