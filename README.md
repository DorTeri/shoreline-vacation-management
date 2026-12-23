# Vacation Management App

A web app to request and validate vacations, with two roles:

- **Requester**: submits vacation requests, edits or cancels them while they are pending, and follows their status.
- **Validator**: reviews every request (filter by status and employee, sort by employee, dates, status or submission date, paginated) and approves or rejects it. A rejection needs a comment. Validators also manage requester accounts and their yearly allowance.

Both roles share a **team calendar** (month, week and a per-person timeline). Validators can approve or reject pending requests straight from it, and land on a **team overview**: what is waiting, who is off, and how the allowance is being used.

Vacation days are working days: weekends and the **public holidays of metropolitan France**, imported from the French government's official calendar, are not deducted.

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
    services/            use cases: requests, calendar, balance, auth, notifications, users, employees, stats, holidays
    events/              in-process domain events -> audit trail + notifications
    database/            entities, migrations, shared queries, demo data; scripts/ = command-line entry points only
    startup.ts           what a local start does before serving: database, migrations, demo data, holidays
    container.ts         composition root (manual dependency injection)
  tests/unit             rules, dates, holidays, CSV, route policies
  tests/integration      the real Lambda handler + PostgreSQL
  tests/fixtures         real public holidays 2026-2028, recorded from the official API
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
npm run dev                 # prepares the database, then the API on http://localhost:3000 (watch mode)
```

`npm run dev` and `npm start` prepare everything before accepting requests, in this order:

1. Create the database named in `.env` if it does not exist, and connect.
2. Apply pending migrations.
3. If the database has **no users at all**, add the demo data. An existing database is never reset or changed: employees, requests and allowances stay as they are. Nothing is seeded when `NODE_ENV=production`.
4. Import the public holidays of this year and next year if they are not there yet (official API, 5 s timeout). If the API cannot be reached, the server starts anyway and says so; what is stored is kept, and anything that needs a missing year answers `503 HOLIDAYS_UNAVAILABLE` until a later start or `npm run db:sync-holidays` imports it.

Each step is safe to repeat, so a second start changes nothing and does not call the API. The log shows what each step did.

The manual commands still exist:
- `npm run db:setup` runs `db:create`, `db:migrate`, `db:seed` and `db:sync-holidays`; each can also be run alone.
- `npm run db:seed` **resets** the demo data (it deletes every user and request first). Seeded dates are relative to today, so the calendar always has something to show.
- `npm run db:sync-holidays` imports or refreshes public holidays (see [feature 7](#7-public-holidays)).
- After pulling new code, `npm run db:migrate` applies new migrations and keeps your data (a start does it too).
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
| Build | `npm run build` (`cef-build` bundle in `dist/`; `node dist/index.js --local 3000` starts it with the same safe startup as `npm start`) | `npm run build` |
| Database | `npm run db:setup`, `db:create`, `db:migrate`, `db:migrate:revert`, `db:seed` (reset), `db:sync-holidays [-- 2026 2027]` | |
| Other | `npm run codegen` (regenerate the handler registry after changing `root.yaml`) | |

GitHub Actions (`.github/workflows/ci.yml`) runs type-check, lint, format check, tests and build for both apps. The backend job uses the PostgreSQL that ships with the Ubuntu runner, so there is no Docker there either.

## Tests

```bash
cd backend
npm test            # 214 tests: 61 unit + 153 integration (needs PostgreSQL, nothing to set up by hand)
npm run test:unit   # unit tests only, no database

cd frontend
npm test            # 81 tests
```

**Backend.** The integration tests use their own database, **`vacation_management_test`**, which is created and migrated before the run with the credentials from `backend/.env`. They never touch the demo database. Every test starts from empty tables. Set `TEST_DB_NAME` to use another test database.

- **Real pipeline.** They call the real Lambda handler with a `CommonEvent`, exactly as the framework's dev server does, so every test goes through routing (`root.yaml`), route policy, DTO parsing, services and PostgreSQL. Nothing is mocked. One exception to "no HTTP server": `builtBundle.test.ts` rebuilds `dist/` with `cef-build` and starts the bundle twice on port 3899 against a populated test database, to prove a start never deletes data (that port must be free).
- **Fixed date.** "Today" is a fixed date (2027-03-10) injected into the container, so the tests give the same result at midnight, at New Year or in any time zone. A test can move it (`setToday`) to check year boundaries.
- **No network.** Every test file starts with the real public holidays of 2026-2028, recorded once from the official API (`tests/fixtures/holidays-metropole.json`) and loaded through the normal sync code with a fake API. The container's holiday client fails the test if anything tries to reach the network; the bundle test stores the holiday years it will check before starting it, so it never calls the API either. Sync and startup tests use the same fake to simulate outages, timeouts, invalid answers and uncovered years.

**Frontend.** These tests cover:
- the router guard (no access without a session, role redirects);
- the auth store (a network error keeps the session, a 401 ends it);
- the form and rejection-comment rules;
- URL query parsing, including invalid calendar dates;
- `useAsyncData` (errors, retry, an older response arriving late);
- the review actions component;
- the employee form (validation, server errors shown on the right field) and the employees page (search, refused deactivation);
- sorting (column toggling, the same order rules as the server) and the sortable column header;
- the notifications store (a new notification tells the open lists to reload) and the dropdown (only its list scrolls, so the header and "Mark all as read" stay in view);
- the calendar grid and the month timeline, and public holidays in the month and week views;
- the request form's day breakdown (what the server computed, holidays named, an error with Try again when the count fails);
- the overview analytics (next time off, who is off, crowded days);
- date ranges (both years shown when a range crosses New Year), and stale review decisions (a 409 refreshes the view).

### Business rules: where they are enforced and tested

| Rule | Enforced in | Database safety net | Tests |
|---|---|---|---|
| 1. End date ≥ start date (one day is fine) | `assertValidRange` in `domain/vacationRules.ts` | `CHECK (end_date >= start_date)` | `tests/unit/vacationRules.test.ts`, `tests/integration/businessRules.test.ts` |
| 2. No overlapping requests for one user | Service query + `assertNoOverlap`. Writes are serialized per user with a row lock. | `EXCLUDE USING gist (user_id =, daterange &&) WHERE status IN (PENDING, APPROVED)` | Same files; includes **two concurrent submissions: exactly one wins** |
| 3. No requests in the past | `assertNotInPast` (today in `APP_TIMEZONE`) | None: `now()` cannot be used in a CHECK | Same files; starting today is allowed, moving an edit into the past is refused |
| 4. Only pending requests can be edited or cancelled, by their owner | `assertEditableByOwner`, `assertCanSubmit`, ownership check (404 for others) | None | Same files, plus `permissions.test.ts` |
| 5. A rejection needs a comment | `assertRejectionComment` (blank or whitespace is refused) | `CHECK (status <> 'REJECTED' OR coalesce(review_comment, '') ~ '\S')` (NULL, empty and whitespace-only all refused), translated to the same API error | Same files; the database check is also tested with direct writes |
| 6. Only validators approve or reject | Route policy `x-auth: VALIDATOR` **and** `assertCanReview` in the service | None | Same files, plus `permissions.test.ts`; includes **two validators at once: one 200, one 409** |

## My features

The brief asks for five. Employee management and public holidays were added last; the team overview came with the Shoreline redesign and is described after them.

### 1. Leave balance (yearly allowance in working days)

- **What it does**:
  - Each user has a yearly allowance (25 working days in the seed). Pending and approved requests use it up; weekends and public holidays don't count.
  - The backend refuses a request that doesn't fit (`422 INSUFFICIENT_BALANCE`), on create and on edit.
  - A request that crosses New Year is checked against each year separately.
  - The request form shows a live breakdown computed by the server: calendar days, weekend days, public holidays, the days deducted, and what is left in each year after them. The balance card can switch between this year and next year.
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

### 7. Public holidays

- **What it does**:
  - Public holidays of **metropolitan France** are imported from the French government's official calendar and stored in PostgreSQL.
  - A holiday that falls on a weekday is not deducted from the allowance. A holiday on a Saturday or Sunday is already a weekend day, so it is not removed twice.
  - The same count is used everywhere: creating and editing a request, the balance (pending and approved), the allowance check, a validator's allowance change, requests crossing New Year, the calendar's request details, the overview, the CSV export and the notifications.
  - The request form shows the breakdown, as the server computes it: calendar days, weekend days, the public holidays on weekdays (name and date), the days deducted and what is left. `GET /requests/preview?startDate&endDate[&excludeId]`.
  - The calendar marks each holiday on its day in the month, week and timeline views, with its name, a violet tint and a landmark icon, which nothing else uses, and a legend entry. On phones, tapping a tinted day names the holiday under the grid.
  - Example: Monday 14 August 2028 off, Tuesday 15 August is Assumption, Wednesday 16 August off → **3 calendar days, 2 deducted**.
- **Why**: in France an employee never spends a vacation day on 14 July. Without holidays, a week with Easter Monday cost 5 days instead of 4, and the validator had to correct it by hand.
- **Source and region**:
  - `https://calendrier.api.gouv.fr/jours-feries/metropole/{year}.json`, published by the French government (Etalab). No key, no account. The answer is `{ "YYYY-MM-DD": "name" }`; the names are the official French ones (*Lundi de Pâques*).
  - The zone is fixed to `metropole` (`HOLIDAY_ZONE` in `domain/holidays.ts`), matching the default `APP_TIMEZONE`, Europe/Paris. There is one calendar for the whole team; Alsace-Moselle and the overseas departments, which have extra holidays, are not handled.
  - Every holiday the API lists counts as a non-working day. The API covers about 20 years back and 5 ahead; outside that it answers 404 (checked: 2000-2031 answer, 2032 does not).
- **Storage**: two tables, created by migration `1766700000000-PublicHolidays`:
  - `public_holidays (date PK, name)`: the date as key, so a day can't be stored twice;
  - `public_holiday_years (year PK, holiday_count, synced_at)`: the years that were imported. This is how "no data for 2029" differs from "2029 has no holidays".
- **Sync**: `npm run db:sync-holidays` imports this year and next year; `npm run db:sync-holidays -- 2025 2026` imports given years (2000-2099).
  - The answer is validated before anything is written: an object of real dates of that year with non-empty names, 1 to 30 of them. An HTML error page, a date from another year or an empty answer is refused.
  - A year is replaced as a whole, in one transaction, only with a valid answer: it is never partly replaced. Running the sync again changes nothing (no duplicates), and a correction from the provider replaces that year.
  - A network error, a timeout (5 s), an HTTP error or an invalid answer leaves that year exactly as it was. A 404 marks the year as not published. The command prints one line per year and exits with code 1 if a year was not imported.
  - A local start imports this year and next year when they are missing. There are no workers, queues or schedules, and the API is never called while handling a vacation request: requests only read the database.
- **Years without data**: the app never guesses. Creating or editing a request, the form's breakdown, a balance, the overview and an allowance change that need such a year answer `503 HOLIDAYS_UNAVAILABLE`, naming the years and how to import them. Lists, the calendar and the CSV still load: a request in such a year shows its day count as "–", and the calendar says that year's holidays are not imported.
- **Effect on existing requests**: vacation days are never stored; they are derived from the dates and the stored holidays each time. So:
  - importing holidays for the first time lowers the days of existing requests that contain a weekday holiday, and their balances with them; dates, statuses and history do not change;
  - if the provider later corrects a year and it is synced again, every request and balance of that year follows. An approved request is not re-checked against the allowance, so in the rare case where a correction adds a holiday, the balance only goes up; if one is removed, a balance can go below zero and shows 0 left, and the validator sees it.
- **Try it**: sign in as Alice, click *New request* and pick a week with a holiday: the breakdown names it and deducts one day less. In the calendar, go to May: 1 and 8 May fall on Saturdays in 2027, Ascension and Whit Monday are marked on their weekdays. From the command line: `npm run db:sync-holidays`.

### Also: team overview and analytics (part of the Shoreline redesign)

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
  - One validator-only endpoint, `GET /stats/overview?year=2027`, counts working days per month and per person with the same rules as the balance, public holidays included. The requester's chart uses the months returned by `GET /me/balance`.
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
- Every write locks the owner's user row (`SELECT … FOR NO KEY UPDATE`), so two submissions from the same user are serialized and the overlap and balance checks never read stale data. Allowance changes and deactivation take the same lock.
- Reviews lock the request row, so two validators can't both decide: the second gets `409 NOT_PENDING`.
- Why `FOR NO KEY UPDATE` and not `FOR UPDATE`: a review inserts a notification for the owner, and that foreign key takes `FOR KEY SHARE` on the owner's row. With `FOR UPDATE`, a review (holding the request row) and the owner's cancel or edit (holding the user row) waited for each other: a deadlock, answered with a 500. `FOR NO KEY UPDATE` still conflicts with itself, so the per-user serialization is unchanged. `tests/integration/concurrency.test.ts` sends approve or reject against cancel or edit at the same moment, 15 times per pair: every outcome is one of the two serial orders (an edit then an approval can both succeed), with exactly the history rows and notifications of what succeeded.
- If PostgreSQL ever aborts a transaction to break a deadlock or a serialization failure anyway, the API answers `409 CONCURRENT_UPDATE` ("try again"), not a 500. Nothing is written in that case.
- The database's exclusion and check constraints are the last line of defence. Their violations are translated into the same API errors.
- The one "overlaps these dates" query is shared (`database/queries.ts`) by the overlap rule, the balance, the calendar and the conflicts panel.

**Dates are strings.**
- Vacation dates are calendar dates, so they stay `YYYY-MM-DD` from the API to the `date` column. The `pg` parser for `date` is overridden so the driver never turns them into time-zone-shifted JS `Date`s.
- "Today" is computed in `APP_TIMEZONE`.
- Working days are counted in constant time (full weeks plus at most six days), then the weekday holidays inside the range are subtracted. A binary search finds the first one, so only the holidays inside the range are visited and a very long range can't block the event loop.
- Dates must fall between 2000 and 2099. This is a technical input bound, not a business rule.

**Pending requests whose start date has passed.** The brief doesn't cover them. The owner can still cancel one but can no longer edit it (rule 3 would refuse its dates anyway). A validator can still approve or reject it, because a late decision is still a decision.

**esbuild-friendly TypeORM.** `cef-build` and `tsx` use esbuild, which does not emit decorator metadata. Every column type is therefore explicit, and migrations are referenced as classes, not globs.

**One start command, safe to repeat.** A local start prepares the database before serving (`src/startup.ts`): create, migrate, seed an empty database, import missing holidays. It runs once per process, before the server listens, never per request. The Lambda `handler` does not run it: on AWS the same steps are deploy-time commands (`db:migrate`, `db:sync-holidays`), so a cold start never waits for migrations or a third-party API, and production never gets demo accounts. Migrations and seeding run under a PostgreSQL advisory lock, and holiday imports under another, so two processes starting together on a new database both start and do the work once (tested). The database scripts (`db:seed`, `db:create` …) live in `src/database/scripts/` as command-line entry points that nothing imports, so they can never run inside the server bundle; a test builds the bundle and starts it twice against a populated database, checking that every row is kept.

**Same-origin frontend.** The framework's dev server answers CORS preflights with `Access-Control-Allow-Headers: *`, and browsers don't accept that wildcard for the `Authorization` header. The frontend therefore calls `/api`, which Vite proxies to the backend.

**Frontend.**
- The router guard restores the session before the first navigation, so no page is reachable without one.
  - A 401 or the token's expiry ends the session and returns the user to the page they were on after signing in.
  - A network error does not sign the user out.
- Every view that loads data uses `useAsyncData`, which gives each view a loading state, an error state with a Retry button, and an empty state. It also ignores responses that arrive after a newer request, for example when the month is changed quickly.
- Review filters, the Review sort order and the calendar's view and date live in the **URL**, so they survive a reload and can be shared. Invalid values in the URL fall back to defaults instead of breaking the page.
- Statuses and colours are defined once (`lib/status.ts`). Approved is solid green and Pending is dashed amber, so they differ by colour **and** shape.
- Below the `md` breakpoint, request lists become cards so the actions stay reachable. The month view shows coloured dots, and tapping a day lists who is off.

**Manual dependency injection.** `container.ts` builds the services once per process (once per warm Lambda). Tests build the same container with a fixed clock. A DI framework would add weight for eight services.

## Known limitations

- **Public holidays** cover metropolitan France only, in their official French names. There are no half days, no company-specific days off, and no per-employee region.
- A start imports a holiday year only when it is missing; a correction published later arrives with `npm run db:sync-holidays`. On AWS Lambda, holidays must be imported at deploy time (see `docs/ARCHITECTURE.md`); nothing refreshes them automatically.
- With no network at the first start, the holidays stay missing and day counts answer 503 until a sync succeeds. There is no offline copy outside the tests.
- An approved request is not re-checked if a holiday correction changes its day count (see feature 7).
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
- `npm audit` (backend) reports 1 high and 5 lower advisories, all in the framework's deployment tooling: `adm-zip` (zip packaging), `aws-sdk` v2 and its `uuid` (through the `aws-lambda` CLI) and an old `esbuild`. None of them is in the server bundle (`dist/index.js` uses the AWS SDK v3 only, for Parameter Store). The frontend's 5 moderate advisories are in development tooling (`glob`/`minimatch` under ESLint and `@vue/test-utils`) and don't reach the built app.

## How I used AI

I used Claude Code to generate the implementation, automated tests, and documentation, while directing the scope, technical requirements, and improvement process.

After the initial implementation, I requested a critical review focusing on architecture, TypeScript quality, readability, business rules, and edge cases. I then evaluated the recommendations and directed a second improvement round, prioritizing correctness, maintainability, and simplicity over unnecessary abstractions.

### Example of correcting an AI recommendation

During the review, the AI suggested introducing a maximum vacation duration of 60 days to prevent excessively large date ranges from blocking the server.

I challenged this approach because the assignment did not define such a business restriction. Instead, I requested an efficient calculation of working days without iterating over every date in the range.

The resulting implementation calculates working days in constant time while preserving the original business requirements.
