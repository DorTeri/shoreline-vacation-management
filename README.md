# Vacation Management App

A web app to request and validate vacations, with two roles:

- **Requester**: submits vacation requests, edits or cancels them while they are pending, and follows their status.
- **Validator**: reviews every request (filter by status and employee, sort by employee, dates, status or submission date, paginated) and approves or rejects it. A rejection needs a comment. Validators also manage requester accounts and their yearly allowance.

Both roles share a **team calendar** (month, week and a per-person timeline). Validators can approve or reject pending requests straight from it, and land on a **team overview**: what is waiting, who is off, and how the allowance is being used.

The interface has its own look, *Shoreline*: a sunrise over the sea on the sign-in page, a teal palette and a sun-on-the-horizon mark.

| Sign in | Team overview (validator) |
|---|---|
| ![Sign in](docs/screenshots/login.jpg) | ![Team overview](docs/screenshots/overview.jpg) |
| **Review with the details panel** | **Team calendar** |
| ![Review](docs/screenshots/review.jpg) | ![Team calendar](docs/screenshots/calendar-month.jpg) |
| **My requests + leave balance** | |
| ![My requests](docs/screenshots/my-requests.jpg) | |

## Stack

| | |
|---|---|
| Frontend | Vue 3 (`<script setup>`, TypeScript), Vue Router, Pinia, Axios, shadcn-vue (reka-ui) + Tailwind CSS v4, Vite |
| Backend | Node.js + TypeScript on the **Common Event Framework** ([`commoneventframework`](https://www.npmjs.com/package/commoneventframework)). No Express. |
| Database | PostgreSQL + TypeORM (migrations, no `synchronize`) |
| Validation | zod (request DTOs, environment, token claims) |
| Auth | JWT (HS256) + bcrypt |
| Tests | Vitest. Backend: unit + integration against a real PostgreSQL test database. Frontend: unit + component tests (jsdom). |
| Tooling | ESLint, Prettier, EditorConfig, GitHub Actions |

No Docker, no Command pattern. `backend/` and `frontend/` each have their own `package.json` and start on their own.

## Project structure

```
backend/                 Node.js API on the Common Event Framework
  src/
    index.ts             CEF entry point: Lambda handler + local dev server
    root.yaml            OpenAPI routes: x-handler, x-inputParser, x-auth (who may call)
    generated/           HandlerRegistry.ts, generated from root.yaml by cef-gen-handlers
    http/                request pipeline: route policy, authentication, parsing, error -> HTTP
    handlers/            thin adapters: one DTO parser + one handler per route
    dto/                 zod request schemas, response DTO mappers, CSV
    domain/              pure business rules, dates, errors, enums, limits (no I/O)
    services/            use cases: requests, calendar, balance, auth, notifications, users, employees, stats
    events/              in-process domain events -> audit trail + notifications
    database/            entities, migrations, shared queries, create/migrate/seed scripts
    container.ts         composition root (manual dependency injection)
  tests/unit             rules, dates, CSV, route policies
  tests/integration      the real Lambda handler + PostgreSQL
frontend/                Vue 3 application
  src/api                axios instance + typed API modules
  src/types              API types and enum constants (mirror the backend DTOs)
  src/stores             auth (session), notifications
  src/router             routes + guard (nothing but /login without a session)
  src/composables        useAsyncData (loading/error/stale responses), useDeepLinkDialog
  src/lib                pure helpers: dates, calendar grid and timeline, overview analytics, URL query parsing, form validation, status styles
  src/views              Login, Overview, MyRequests, Review, Employees, Calendar, NotFound
  src/components         brand/, layout/, common/, requests/, calendar/, employees/, notifications/, ui/ (generated shadcn-vue)
docs/ARCHITECTURE.md     the plan written before coding, with the decisions taken since
```

## Install and run

### Prerequisites

- **Node.js 24** (`.nvmrc`; anything ≥ 20.19 works).
- **PostgreSQL ≥ 13**, running locally. The schema uses the `btree_gist` extension, which ships with the standard PostgreSQL packages (contrib). The database user must be allowed to create a database and that extension; the default `postgres` superuser is fine.

### 1. Database and backend

```bash
cd backend
npm install
cp .env.example .env        # PowerShell: Copy-Item .env.example .env
# edit .env: DB_USER / DB_PASSWORD (and DB_HOST / DB_PORT) for your PostgreSQL
npm run db:setup            # creates the database, runs the migrations, seeds demo data
npm run dev                 # API on http://localhost:3000 (watch mode)
```

- `db:setup` runs `db:create`, `db:migrate` and `db:seed`; each can also be run alone.
- `npm run db:seed` resets the demo data at any time. Seeded dates are relative to today, so the calendar always has something to show.
- After pulling new code, `npm run db:migrate` applies new migrations and keeps your data.
- API docs (the framework's Swagger UI): **http://localhost:3000/doc**. Health check: `GET /health`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

The Vite dev server proxies `/api` to `http://localhost:3000`. `frontend/.env.example` lists the two optional settings (`VITE_API_PROXY_TARGET`, `VITE_API_BASE_URL`).

### Demo accounts

Password for every account: **`Password123!`**. In development, the login page has buttons that fill them in (they are left out of production builds).

| Email | Role |
|---|---|
| claire@example.com | Validator |
| alice@example.com | Requester |
| bob@example.com | Requester |
| carla@example.com | Requester |
| david@example.com | Requester |

### Scripts

| | Backend | Frontend |
|---|---|---|
| Start | `npm run dev` (watch) / `npm start` | `npm run dev` |
| Type-check | `npm run typecheck` | `npm run typecheck` (app and tests) |
| Lint | `npm run lint` | `npm run lint` |
| Format | `npm run format` / `npm run format:check` | `npm run format` / `npm run format:check` |
| Test | `npm test` / `npm run test:unit` | `npm test` |
| Build | `npm run build` (`cef-build` bundle in `dist/`, run it with `node dist/index.js --local 3000`) | `npm run build` |
| Other | `npm run codegen` (regenerate the handler registry after changing `root.yaml`), `npm run db:migrate:revert` | |

GitHub Actions (`.github/workflows/ci.yml`) runs type-check, lint, format check, tests and build for both apps. The backend job uses the PostgreSQL that ships with the Ubuntu runner, so there is no Docker there either.

## Tests

```bash
cd backend
npm test            # 152 tests: 45 unit + 107 integration (needs PostgreSQL, nothing to set up by hand)
npm run test:unit   # unit tests only, no database

cd frontend
npm test            # 60 tests
```

**Backend.** The integration tests use their own database, **`vacation_management_test`**, which is created and migrated before the run with the credentials from `backend/.env`. They never touch the demo database. Every test starts from empty tables.

- **Real pipeline.** They call the real Lambda handler with a `CommonEvent`, exactly as the framework's dev server does, so every test goes through routing (`root.yaml`), route policy, DTO parsing, services and PostgreSQL. There is no HTTP server and nothing is mocked.
- **Fixed date.** "Today" is a fixed date (2027-03-10) injected into the container, so the tests give the same result at midnight, at New Year or in any time zone. A test can move it (`setToday`) to check year boundaries.

**Frontend.** These tests cover:
- the router guard (no access without a session, role redirects);
- the auth store (a network error keeps the session, a 401 ends it);
- the form and rejection-comment rules;
- URL query parsing, including invalid calendar dates;
- `useAsyncData` (errors, retry, an older response arriving late);
- the review actions component;
- the employee form (validation, server errors shown on the right field) and the employees page (search, refused deactivation);
- sorting (column toggling, the same order rules as the server) and the sortable column header;
- the notifications store (a new notification tells the open lists to reload);
- the calendar grid and the month timeline;
- the overview analytics (working days per month, next time off, who is off, crowded days).

### Business rules: where they are enforced and tested

| Rule | Enforced in | Database safety net | Tests |
|---|---|---|---|
| 1. End date ≥ start date (one day is fine) | `assertValidRange` in `domain/vacationRules.ts` | `CHECK (end_date >= start_date)` | `tests/unit/vacationRules.test.ts`, `tests/integration/businessRules.test.ts` |
| 2. No overlapping requests for one user | Service query + `assertNoOverlap`. Writes are serialized per user with a row lock. | `EXCLUDE USING gist (user_id =, daterange &&) WHERE status IN (PENDING, APPROVED)` | Same files; includes **two concurrent submissions: exactly one wins** |
| 3. No requests in the past | `assertNotInPast` (today in `APP_TIMEZONE`) | None: `now()` cannot be used in a CHECK | Same files; starting today is allowed, moving an edit into the past is refused |
| 4. Only pending requests can be edited or cancelled, by their owner | `assertEditableByOwner`, `assertCanSubmit`, ownership check (404 for others) | None | Same files, plus `permissions.test.ts` |
| 5. A rejection needs a comment | `assertRejectionComment` (blank or whitespace is refused) | `CHECK (status <> 'REJECTED' OR length(btrim(review_comment)) > 0)`, translated to the same API error | Same files |
| 6. Only validators approve or reject | Route policy `x-auth: VALIDATOR` **and** `assertCanReview` in the service | None | Same files, plus `permissions.test.ts`; includes **two validators at once: one 200, one 409** |

## My features

The brief asks for five; employee management and the team overview were added last.

### 1. Leave balance (yearly allowance in working days)

- **What it does**:
  - Each user has a yearly allowance (25 working days in the seed). Pending and approved requests use it up; weekends don't count.
  - The backend refuses a request that doesn't fit (`422 INSUFFICIENT_BALANCE`), on create and on edit.
  - A request that crosses New Year is checked against each year separately.
  - The request form shows a live preview: the vacation days the dates use, and what is left in that year after them. The balance card can switch between this year and next year.
- **Why**: without it, nothing stops someone from asking for 60 days, and the validator has to do the maths by hand. The rule belongs in the backend.
- **Try it**: sign in as Alice, click *New request*, pick dates and watch the preview. Ask for more than what's left and the server refuses. API: `GET /me/balance?year=2027`.

### 2. Request history (audit trail)

- **What it does**: every state change is stored with who made it, when and the comment, and shown as a timeline in the request details. That covers submitted, cancelled, approved, rejected, and edited (with what changed: the dates, the reason, or both).
- **Why**: "who rejected my vacation, why, and when did I change the dates?" is the first question in any dispute. History rows are written by domain events **inside the same transaction** as the change, so history can never disagree with the data.
- **Try it**: as Alice, edit a pending request, then open it (eye icon) and look at *History*. As Claire, open any request.

### 3. In-app notifications

- **What it does**:
  - Validators are notified when a request is submitted, edited or cancelled.
  - Requesters are notified when their request is approved or rejected, with the comment.
  - A bell shows the unread count (polled every 30 s) and has "mark all as read". Clicking a notification opens the request.
  - When a poll brings a new notification, the open list reloads with it: the Review table and the calendar for a validator, *My requests* and the balance for a requester.
- **Why**: without it, a requester has to keep refreshing the page, and a validator doesn't know there is work waiting.
- **Try it**: as Alice, submit a request. Sign in as Claire: the bell shows it. Reject it with a comment, then sign in as Alice: the bell shows the decision and the reason.

### 4. Team coverage

- **What it does**: when a validator reviews a request (from the list or the calendar), a *Team coverage* panel lists the teammates already off (approved or pending) on those dates. The calendar also flags busy working days (3 or more people off) with a flame counter.
- **Why**: the real question behind approving a vacation is "who is still working that week?". This answers it at the moment of the decision.
- **Try it**: as Claire, open Bob's or Carla's seeded pending request: Alice is off on some of the same days. In the calendar, look for days with a flame. API: `GET /requests/:id/conflicts`.

### 5. CSV export

- **What it does**:
  - Validators export the current filtered list (status, employee) as CSV: employee, dates, calendar and working days, status, reason, reviewer, comment, submitted at.
  - The file is UTF-8 with a BOM, so Excel opens accented names correctly.
  - Cells starting with `= + - @` are neutralised, to prevent **CSV/formula injection** from user-typed text.
  - Above 5,000 matching rows the export is refused with a clear message (`EXPORT_TOO_LARGE`) instead of being cut silently.
- **Why**: HR and payroll work in spreadsheets, and exporting is how the data gets to them.
- **Try it**: as Claire, open *Review*, choose filters and click *Export CSV*. API: `GET /requests/export?status=APPROVED`.

### 6. Employee management

- **What it does**:
  - Validators get an *Employees* page listing every requester with their email, annual allowance and status (Active or Inactive), with a search box and a status filter.
  - They can create a requester (full name, email, initial password, allowance: 25 by default), edit the name, email and allowance, and deactivate or reactivate the account.
- **Why**: the allowance was 25 days for everyone and accounts only came from the seed. Real teams have part-timers, new joiners and leavers; a validator can now handle that without touching the database.
- **Business rules**:
  - Accounts created here are always requesters. Validator accounts cannot be edited, deactivated or reactivated through these routes (403). There is no admin role: the route policy (`x-auth: VALIDATOR`) and the service both check the caller.
  - Emails are trimmed and lower-cased, as at login, and unique whatever their case (`409 EMAIL_TAKEN`, backed by the database's unique index).
  - Passwords are hashed with the same bcrypt settings as the seed (at least 8 characters, at most 72 bytes, the bcrypt limit). No response contains a password hash.
  - The allowance is a whole number from 0 to 365. The upper bound is a technical limit, not a business rule.
- **How an allowance change affects balances**:
  - An employee has a single allowance, and the existing balance logic computes every year's balance from it. It is not stored per year.
  - So a change applies at once to the current year and every later year. Past years are shown with the new value too, because there is no per-year history of allowances.
  - The new value must cover the working days already reserved (pending and approved) in the current year and in every later year. Otherwise the change is refused with `422 ALLOWANCE_BELOW_RESERVED`, naming the year and the number of days. Past years don't block a change: they are closed.
  - The update locks the employee's row, the same lock a vacation request takes, so a new request and an allowance cut for the same person run one after the other. A test sends both at once: exactly one succeeds.
- **Deactivation (soft, never a deletion)**:
  - A flag (`users.is_active`) is set. Requests, their history, approved vacations (still shown on the calendar) and notifications are all kept.
  - A deactivated account cannot sign in (`401 ACCOUNT_INACTIVE`, given only after a correct password). An existing token stops working at its next call, because every call loads the user from the database. A request write that was already in flight is refused under the row lock.
  - Deactivation is refused while the employee has pending requests (`409 PENDING_REQUESTS_EXIST`). Nothing is cancelled or rejected silently: the validator resolves them first, and the dialog links to them.
  - Reactivation restores access, with all history intact.
- **Try it**: as Claire, open *Employees* and click *New employee*. Give the new employee 12 days, then sign in as them: the balance card shows 12. Submit a 5-day request. As Claire, try lowering the allowance to 4: refused. Try deactivating: refused while the request is pending. Reject the request, deactivate, and the employee's open session ends. API: `GET /employees`, `POST /employees`, `PUT /employees/:id`, `POST /employees/:id/deactivate`, `POST /employees/:id/reactivate`.

### 7. Team overview and analytics

- **What it does**:
  - Validators land on an *Overview* page showing four headline numbers: pending requests (and how long the oldest has waited), who is off today, days approved this year, and crowded days (3 or more people off) in the next 30 days.
  - Below them:
    - vacation days per month, approved and pending stacked, for this year or next;
    - the allowance each person has used;
    - a two-week "who's off" grid (select a block to open the request);
    - the five pending requests that start soonest, flagged when they overlap someone else.
  - On wide screens the *Review* page shows the selected request beside the table, with the employee's balance for that year. *Employees* shows each person's usage.
  - Requesters see their balance as a ring, a countdown to their next time off and their days per month.
- **Why**: the validator should see where attention is needed without opening four pages, and a requester should see at a glance what is left and what is next.
- **How**:
  - One validator-only endpoint, `GET /stats/overview?year=2027`, counts working days per month and per person with the same rules as the balance.
  - A request that crosses a month or New Year is split between them.
  - The two-week grid and the crowded days reuse the calendar API.
  - Everything reloads when a notification arrives.
- **Try it**: sign in as Claire. Approve Alice's pending request from *Waiting for you*: the headline numbers, the chart and the allowance bars move with it.

## Technical decisions

**The Common Event Framework, used as intended.**
- Routes live in `src/root.yaml` (OpenAPI 3 with `x-handler` and `x-inputParser`).
- `cef-gen-handlers` generates the static handler registry, so the esbuild bundle (`cef-build`) contains every handler.
- The same exported `handler` runs on AWS Lambda, in the framework's dev server and in the integration tests.
- Responses, including the CSV, go through the framework's `Response` class, so its headers (CORS) always apply.

**A thin pipeline on top of the framework** (`src/http/dispatch.ts`): match the route, apply its **route policy**, run the **input parser (DTO)**, run the **handler**, and map any error in one place.
- **Policies sit next to each route** in `root.yaml` (`x-auth: public | authenticated | VALIDATOR | [roles]`). Routes are **closed by default**: one without `x-auth` needs a session. A test checks that only `GET /health` and `POST /auth/login` are public. The framework's ops routes (`/context`, `/info`, `/parameter-store/*`) are validator-only, and `/doc` is public.
- **Authentication runs before input parsing**, so an anonymous caller gets a 401, never a validation message. Each authenticated call loads the user: a deleted or deactivated user's token stops working, and a role change applies at once.
- **Services check roles again** (`assertCanSubmit`, `assertCanReview`, `assertCanSeeTeamRequests`, `assertCanManageEmployees`), so a use case is safe whoever calls it.

**Layers and types.**
- **Layers**: `handlers` are HTTP adapters with no logic; `services` hold the use cases and transactions; `domain` holds pure rules with no I/O.
- **DTOs are zod schemas.** Their inferred types are the TypeScript types, so validation and types cannot drift. Request bodies are strict: an unknown field is a 400.
- **Responses go through explicit mappers**, so entities and `password_hash` never leak.
- **Errors**: a shape problem is a 400 with per-field details. A broken business rule is a typed `DomainError` (409 or 422) with a stable `code` from the `ErrorCode` constant.
- **Enums** (roles, statuses, history actions, notification types, error codes, event types) are `as const` objects with derived union types. The frontend mirrors them in `src/types/api.ts`.

**No Command pattern, but side effects kept out of the use cases.** Services expose plain methods (`create`, `approve` …). The audit trail and notifications subscribe to typed **domain events**. Events are published with the transaction's `EntityManager`, so a failed side effect rolls back the change.

**Correct under concurrency.**
- Every write locks the owner's user row (`SELECT … FOR UPDATE`), so two submissions from the same user are serialized and the overlap and balance checks never read stale data. Allowance changes and deactivation take the same lock.
- Reviews lock the request row, so two validators can't both decide: the second gets `409 NOT_PENDING`.
- The database's exclusion and check constraints are the last line of defence. Their violations are translated into the same API errors.
- The one "overlaps these dates" query is shared (`database/queries.ts`) by the overlap rule, the balance, the calendar and the conflicts panel.

**Dates are strings.**
- Vacation dates are calendar dates, so they stay `YYYY-MM-DD` from the API to the `date` column. The `pg` parser for `date` is overridden so the driver never turns them into time-zone-shifted JS `Date`s.
- "Today" is computed in `APP_TIMEZONE`.
- Working days are counted in constant time (full weeks plus at most six days), so a very long range can't block the event loop.
- Dates must fall between 2000 and 2099. This is a technical input bound, not a business rule.

**Pending requests whose start date has passed.** The brief doesn't cover them. The owner can still cancel one but can no longer edit it (rule 3 would refuse its dates anyway). A validator can still approve or reject it, because a late decision is still a decision.

**esbuild-friendly TypeORM.** `cef-build` and `tsx` use esbuild, which does not emit decorator metadata. Every column type is therefore explicit, and migrations are referenced as classes, not globs.

**Same-origin frontend.** The framework's dev server answers CORS preflights with `Access-Control-Allow-Headers: *`, and browsers don't accept that wildcard for the `Authorization` header. The frontend therefore calls `/api`, which Vite proxies to the backend.

**Frontend.**
- The router guard restores the session before the first navigation, so no page is reachable without one.
  - A 401 or the token's expiry ends the session and returns the user to the page they were on after signing in.
  - A network error does not sign the user out.
- Every view that loads data uses `useAsyncData`, which gives each view a loading state, an error state with a Retry button, and an empty state. It also ignores responses that arrive after a newer request, for example when the month is changed quickly.
- Review filters, the Review sort order and the calendar's view and date live in the **URL**, so they survive a reload and can be shared. Invalid values in the URL fall back to defaults instead of breaking the page.
- Statuses and colours are defined once (`lib/status.ts`). Approved is solid green and Pending is dashed amber, so they differ by colour **and** shape.
- Below the `md` breakpoint, request lists become cards so the actions stay reachable. The month view shows coloured dots, and tapping a day lists who is off.

**Manual dependency injection.** `container.ts` builds the services once per process (once per warm Lambda). Tests build the same container with a fixed clock. A DI framework would add weight for seven services.

## Known limitations

- **Public holidays** are not modelled: working days are Monday to Friday. There are no half days.
- One team and one validator pool: no departments, no per-team calendars, no delegation.
- The JWT is stored in `localStorage`, which an XSS bug could read. An httpOnly cookie with CSRF protection would be safer. There is no refresh token: the session lasts 8 h.
- No login rate limiting or account lockout. On AWS Lambda this belongs in front of the function (API Gateway throttling or a WAF rule) rather than in process memory.
- Validator accounts still come from the seed: employee management covers requesters only, by design.
- There is no password reset or change: a validator sets the initial password when creating the account.
- Account changes (creation, edits, deactivation) are not in the request audit trail, which records vacation requests only.
- Reactivating an account makes its existing, unexpired tokens work again (sessions last 8 h).
- The employees page loads every requester at once and filters in the browser. That suits a team; a large company would need server-side search and pagination.
- Notifications are polled every 30 s; there are no WebSockets, SSE or e-mails.
- "Today" for the past-date rule is the server's `APP_TIMEZONE`. A browser in another time zone can briefly disagree around midnight; the server's answer wins.
- Requesters see teammates' names and dates in the calendar (as required), but not their reasons.
- After an action removes the button that opened it (cancelling a request, rejecting from the calendar), keyboard focus returns to the top of the page instead of a nearby element.
- The frontend types mirror the backend DTOs by hand. Generating them from `root.yaml` would remove that duplication, but needs response schemas in the spec, which only cover inputs and errors today.
- Logging is `console.error` for unexpected errors only; there is no structured logging or request ID.
- `npm audit` reports moderate advisories in development tooling (the shadcn-vue CLI, and esbuild 0.15 pulled in by the framework). They don't reach the built app.

## How I used AI

I used Claude Code to generate the implementation, automated tests, and documentation, while directing the scope, technical requirements, and improvement process.

After the initial implementation, I requested a critical review focusing on architecture, TypeScript quality, readability, business rules, and edge cases. I then evaluated the recommendations and directed a second improvement round, prioritizing correctness, maintainability, and simplicity over unnecessary abstractions.

### Example of correcting an AI recommendation

During the review, the AI suggested introducing a maximum vacation duration of 60 days to prevent excessively large date ranges from blocking the server.

I challenged this approach because the assignment did not define such a business restriction. Instead, I requested an efficient calculation of working days without iterating over every date in the range.

The resulting implementation calculates working days in constant time while preserving the original business requirements.
