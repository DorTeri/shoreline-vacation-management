# Vacation Management App

A web app to request and validate vacations, with two roles:

- **Requester**: submits vacation requests, edits or cancels them while they are pending, and follows their status.
- **Validator**: reviews every request (filter by status and employee, sort by employee, dates, status or submission date, paginated) and approves or rejects it. A rejection needs a comment. Validators also manage requester accounts and their yearly allowance.

Both roles share a **team calendar** (month, week and a per-person timeline). Validators can approve or reject pending requests straight from it, and land on a **team overview**: what is waiting, who is off, and how the allowance is being used.

Vacation days are working days. The project assumes that **the organization treats all imported metropolitan France public holidays as non-working days**, so weekends and those holidays (imported from the French government's official calendar) are not deducted.

The interface has its own look, *Shoreline*: a sunrise over the sea on the sign-in page, a teal palette and a sun-on-the-horizon mark.

| Sign in | Team overview (validator) |
|---|---|
| ![Sign in](docs/screenshots/login.jpg) | ![Team overview](docs/screenshots/overview.jpg) |
| **Review with the details panel** | **Team calendar** |
| ![Review](docs/screenshots/review.jpg) | ![Team calendar](docs/screenshots/calendar-month.jpg) |
| **My requests + leave balance** | |
| ![My requests](docs/screenshots/my-requests.jpg) | |

## Contents

- [Install and run](#install-and-run): [prerequisites](#prerequisites), [backend](#terminal-1-database-and-backend), [frontend](#terminal-2-frontend), [demo accounts](#demo-accounts), [scripts](#scripts)
- [Tests](#tests) and [where each business rule is enforced](#business-rules-where-they-are-enforced-and-tested)
- [My features](#my-features): what each one does, why, and how to try it
- [Technical decisions](#technical-decisions)
- [Known limitations](#known-limitations)
- [How I used AI](#how-i-used-ai)
- [Stack](#stack) and [project structure](#project-structure)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): the plan written before coding, the decisions taken since, and implementation details

## Install and run

### Prerequisites

- **Node.js 24**, the version in `.nvmrc`. The project was tested with Node.js 24 and npm 11, and CI uses the same `.nvmrc`.
- **PostgreSQL, installed and running** before the backend starts. It was tested with PostgreSQL 18. The schema uses the `btree_gist` extension, which ships with the standard PostgreSQL packages (contrib). The database user must be allowed to create a database and that extension; the default `postgres` superuser is fine.
- **Internet access on the first backend start.** It imports this year's and next year's public holidays from the French government's API (see [what a start does](#what-a-backend-start-does)).

Run the backend and the frontend in **two terminals**, both starting from the repository root. Each app installs and starts on its own.

### Terminal 1: database and backend

```bash
cd backend
npm ci
cp .env.example .env        # PowerShell: Copy-Item .env.example .env
# edit .env: DB_USER and DB_PASSWORD (and DB_HOST / DB_PORT) for your PostgreSQL
npm run dev                 # prepares the database, then serves the API on http://localhost:3000 (watch mode)
```

- `npm ci` installs exactly the versions in `package-lock.json`.
- `JWT_SECRET` in `.env.example` is a placeholder. It is fine on your own machine; **replace it with a long random value before any shared or public deployment**.
- `npm start` does the same as `npm run dev`, without watch mode.

### Terminal 2: frontend

```bash
cd frontend
npm ci
npm run dev                 # http://localhost:5173
```

The Vite dev server proxies `/api` to `http://localhost:3000`. `frontend/.env.example` lists the two optional settings (`VITE_API_PROXY_TARGET`, `VITE_API_BASE_URL`).

Open **http://localhost:5173** and sign in with a demo account.

### Demo accounts

Password for every account: **`Password123!`**. In development, the login page has buttons that fill them in (they are left out of production builds).

| Email | Role |
|---|---|
| claire@example.com | Validator |
| alice@example.com | Requester |
| bob@example.com | Requester |
| carla@example.com | Requester |
| david@example.com | Requester |

### What a backend start does

`npm run dev` and `npm start` prepare the database before accepting requests, in this order:

1. Create the database named in `.env` if it does not exist, and connect.
2. Apply pending migrations.
3. If the database has **no users at all**, add the demo data. Nothing is seeded when `NODE_ENV=production`.
4. Import the public holidays of this year and next year if they are not there yet (official API, 5 s timeout). If the API cannot be reached, the server starts anyway and says so. What is stored is kept, and anything that needs a missing year answers `503 HOLIDAYS_UNAVAILABLE` until a later start or `npm run db:sync-holidays` imports it.

**Your data is kept.** A start never resets or deletes business data: employees, requests, allowances, history and notifications stay as they are. A start can still make two kinds of change: a new migration updates the schema, and the holiday step adds the holiday years that are missing.

When the schema is up to date and both holiday years are already stored, a restart changes nothing and does not call the holiday API. It does call the API when a year is still missing, for example after a failed import, or after New Year, when the next year becomes needed. The log shows what each step did.

### Database commands

> **Warning:** `npm run db:seed` and `npm run db:setup` (which runs `db:seed`) **reset the demo data**. They delete every user, request, history entry and notification in the database named in `.env`, then add the demo data again. A normal start never does this, and `db:seed` refuses to run when `NODE_ENV=production`.

- `npm run db:setup` runs `db:create`, `db:migrate`, `db:seed` and `db:sync-holidays`; each can also be run alone.
- Seeded dates are relative to today, so the calendar always has something to show.
- `npm run db:sync-holidays` imports or refreshes the holidays of this year and next year; `npm run db:sync-holidays -- 2028` imports given years (see [feature 7](#7-public-holidays)).
- After pulling new code, `npm run db:migrate` applies new migrations and keeps your data (a start does it too).

**API documentation and health check.**
- `GET /health` is the health check.
- **http://localhost:3000/doc** is the framework's interactive API reference, built from `root.yaml`. It is rendered with Scalar, which the page loads from a CDN, so it needs internet access. `GET /doc/spec` returns the OpenAPI document.

### Scripts

| | Backend | Frontend |
|---|---|---|
| Install | `npm ci` | `npm ci` |
| Start | `npm run dev` (watch) / `npm start` | `npm run dev` / `npm run preview` (after a build) |
| Type-check | `npm run typecheck` | `npm run typecheck` (app and tests) |
| Lint | `npm run lint` | `npm run lint` |
| Format | `npm run format` / `npm run format:check` | `npm run format` / `npm run format:check` |
| Test | `npm test` / `npm run test:unit` / `npm run test:watch` | `npm test` |
| Build | `npm run build` (`cef-build` bundle in `dist/`; `node dist/index.js --local 3000` starts it with the same startup as `npm start`) | `npm run build` |
| Database | `npm run db:setup` (resets), `db:create`, `db:migrate`, `db:migrate:revert`, `db:seed` (resets), `db:sync-holidays [-- 2026 2027]` | |
| Other | `npm run codegen` (regenerate the handler registry after changing `root.yaml`) | |

**Continuous integration.** `.github/workflows/ci.yml` runs type-check, lint, format check, tests and build for both apps, on every push and pull request. The backend job uses the PostgreSQL that comes with the Ubuntu runner, so there is no Docker there either. All of these checks were also run locally before submission.

## Tests

```bash
# from the repository root
cd backend
npm test            # 214 tests: 61 unit + 153 integration (needs PostgreSQL running; nothing to set up by hand)
npm run test:unit   # unit tests only, no database

cd ../frontend
npm test            # 81 tests
```

### Backend

The integration tests use their own database, **`vacation_management_test`**. It is created and migrated before the run, with the credentials from `backend/.env`. The tests never touch the demo database, and every test starts from empty tables. Set `TEST_DB_NAME` to use another test database.

- **Real pipeline and database.** The tests call the real Lambda handler with a `CommonEvent`, exactly as the framework's dev server does. Every test therefore goes through routing (`root.yaml`), route policy, DTO parsing, services and a real PostgreSQL database. No service, repository or database call is mocked.
- **Injected clock.** "Today" is a fixed date (2027-03-10) injected into the container, so the tests give the same result at midnight, at New Year or in any time zone. A test can move it (`setToday`) to check year boundaries.
- **No network: the holiday API is replaced by a fake.**
  - Every test file starts with the real public holidays of 2026-2028, recorded once from the official API (`tests/fixtures/holidays-metropole.json`). They are loaded through the normal sync code with a fake API.
  - The container's holiday client fails the test if anything tries to reach the network.
  - Sync and startup tests use the same fake to simulate outages, timeouts, invalid answers and uncovered years.
- **Real processes where it matters.**
  - `builtBundle.test.ts` rebuilds `dist/` with `cef-build` and starts the bundle twice, on port 3899, against a populated test database. It proves that a start never deletes data. Port 3899 must be free, and the test stores the holiday years the bundle needs first, so the bundle never calls the API either.
  - The concurrency and startup tests send real simultaneous requests, and run two startups at once.

### Frontend

The frontend tests are unit and component tests (jsdom). Where a component calls the backend, the API module is mocked. They cover:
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
| 2. No overlapping requests for one user | Service query + `assertNoOverlap`. A requester's writes first lock that employee's user row, so they run one at a time. | `EXCLUDE USING gist (user_id =, daterange &&) WHERE status IN (PENDING, APPROVED)` | Same files; includes **two concurrent submissions: exactly one wins** |
| 3. No requests in the past | `assertNotInPast` (today in `APP_TIMEZONE`) | None, on purpose. A `CHECK` is evaluated again whenever a row is updated or restored, so a rule tied to "today" would later reject rows that were valid when written. Whether a request is in the past depends on when it is submitted or edited, so the application checks it at that moment. | Same files; starting today is allowed, moving an edit into the past is refused |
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
  - An employee has a single allowance, and every year's balance is computed from it; it is not stored per year. So a change applies at once to the current year and every later year, and past years are shown with the new value too.
  - The new value must cover the working days already reserved (pending and approved) in the current year and in every later year. Otherwise the change is refused with `422 ALLOWANCE_BELOW_RESERVED`, naming the year and the number of days. Past years don't block a change: they are closed.
  - The update locks the employee's user row, the same lock the employee's own request writes take, so a new request and an allowance cut for the same person run one after the other. A test sends both at once: exactly one succeeds.
- **Deactivation (soft, never a deletion)**:
  - A flag (`users.is_active`) is set. Requests, their history, approved vacations (still shown on the calendar) and notifications are all kept.
  - A deactivated account cannot sign in (`401 ACCOUNT_INACTIVE`, given only after a correct password). An existing token stops working at its next call, because every call loads the user from the database. A request write that was already in flight is refused under the row lock.
  - Deactivation is refused while the employee has pending requests (`409 PENDING_REQUESTS_EXIST`). Nothing is cancelled or rejected silently: the validator resolves them first, and the dialog links to them.
  - Reactivation restores access, with all history intact.
- **Try it**: as Claire, open *Employees* and click *New employee*. Give the new employee 12 days, then sign in as them: the balance card shows 12. Submit a 5-day request. As Claire, try lowering the allowance to 4: refused. Try deactivating: refused while the request is pending. Reject the request, deactivate, and the employee's open session ends. API: `GET /employees`, `POST /employees`, `PUT /employees/:id`, `POST /employees/:id/deactivate`, `POST /employees/:id/reactivate`.

### 7. Public holidays

- **Project assumption**: the organization treats all imported metropolitan France public holidays as non-working days. There is one holiday calendar for the whole team; organization-specific days off and per-employee calendars are not handled (see [known limitations](#public-holidays)).
- **What it does**:
  - The public holidays of **metropolitan France** are imported from the French government's official calendar and stored in PostgreSQL.
  - A holiday that falls on a weekday is not deducted from the allowance. A holiday on a Saturday or Sunday is already a weekend day, so it is not removed twice.
  - The same count is used everywhere: creating and editing a request, the balance (pending and approved), the allowance check, a validator's allowance change, requests crossing New Year, the calendar's request details, the overview, the CSV export and the notifications.
  - The request form shows the breakdown as the server computes it: calendar days, weekend days, the public holidays on weekdays (name and date), the days deducted and what is left (`GET /requests/preview?startDate&endDate[&excludeId]`).
  - The calendar marks each holiday on its day in the month, week and timeline views, with its name, a violet tint and a landmark icon, which nothing else uses, and a legend entry. On phones, tapping a tinted day names the holiday under the grid.
- **Why**: under that assumption, a week that contains Easter Monday should cost 4 days, not 5. Without holidays, the validator had to correct such requests by hand.
- **Source and region**:
  - `https://calendrier.api.gouv.fr/jours-feries/metropole/{year}.json`, published by the French government (Etalab). No key, no account. The answer is `{ "YYYY-MM-DD": "name" }`; the names are the official French ones (*Lundi de Pâques*).
  - The zone is fixed to `metropole` (`HOLIDAY_ZONE` in `domain/holidays.ts`), matching the default `APP_TIMEZONE`, Europe/Paris. Every holiday the API lists counts as a non-working day.
  - The API only publishes a limited range of years and answers 404 outside it. When checked on 22 December 2026, it answered for 2000-2031 and returned 404 for 2032.
- **Sync**:
  - A first start imports this year and next year. `npm run db:sync-holidays` does the same on demand, and `npm run db:sync-holidays -- 2028` imports given years (2000-2099).
  - An answer is validated before anything is written, and a year is replaced as a whole, in one transaction. A network error, a timeout, an HTTP error or an invalid answer leaves that year exactly as it was.
  - The API is never called while handling a vacation request: requests only read the database. There are no workers, queues or schedules.
- **Years without data**: the app never guesses. Anything that has to count days in a year that was not imported (creating or editing a request, the form's breakdown, a balance, the overview, an allowance change) answers `503 HOLIDAYS_UNAVAILABLE`, naming the years and how to import them. Lists, the calendar and the CSV still load, with "–" as the day count.
- **Effect on existing requests**: vacation days are never stored; they are derived from the dates and the stored holidays each time. Importing or correcting a year therefore updates the day counts and balances of that year's requests; dates, statuses and history do not change.
- More details (storage, validation, startup, deployment): [`docs/ARCHITECTURE.md` §9](docs/ARCHITECTURE.md#9-public-holidays-seventh-feature).
- **Try it** (with the years a first start imports, 2026 and 2027 when started in 2026):
  - Sign in as Alice, click *New request* and pick **Monday 29 March to Friday 2 April 2027**. The breakdown names *Lundi de Pâques* (Easter Monday, 29 March) and deducts **4 days instead of 5**.
  - In the calendar, go to May 2027: 1 and 8 May fall on Saturdays, while Ascension (Thursday 6 May) and Whit Monday (17 May) are marked on their weekdays.
  - For a date in a later year, import it first, for example `npm run db:sync-holidays -- 2028`. Until then, that year's day counts answer 503.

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
- **Policies sit next to each route** in `root.yaml` (`x-auth: public | authenticated | VALIDATOR | [roles]`). Routes are **closed by default**: one without `x-auth` needs a session.
- **Public routes**:
  - Of the application's own endpoints, only `GET /health` and `POST /auth/login` are public; a test checks it.
  - The framework adds its own routes. Its API documentation (`GET /doc`, `GET /doc/spec`) is public, and its operational routes (`/context`, `/dependencies`, `/info`, `/parameter-store/*`) need a validator session.
- **Authentication runs before input parsing**, so an anonymous caller gets a 401, never a validation message. Each authenticated call loads the user: a deleted or deactivated user's token stops working, and a role change applies at once.
- **Services check roles again** (`assertCanSubmit`, `assertCanReview`, `assertCanSeeTeamRequests`, `assertCanManageEmployees`), so a use case is safe whoever calls it.

**Layers and types.**
- **Layers**: `handlers` are HTTP adapters with no logic; `services` hold the use cases and transactions; `domain` holds pure rules with no I/O.
- **DTOs are zod schemas.** Their inferred types are the TypeScript types, so validation and types cannot drift. Request bodies are strict: an unknown field is a 400.
- **Responses go through explicit mappers**, so entities and `password_hash` never leak.
- **Errors**: a shape problem is a 400 with per-field details. A broken business rule is a typed `DomainError` (409 or 422) with a stable `code` from the `ErrorCode` constant.
- **Enums** (roles, statuses, history actions, notification types, error codes, event types) are `as const` objects with derived union types. The frontend mirrors them in `src/types/api.ts`.

**No Command pattern, but side effects kept out of the use cases.** Services expose plain methods (`create`, `approve` …). The audit trail and notifications subscribe to typed **domain events**. Events are published with the transaction's `EntityManager`, so a failed side effect rolls back the change.

**Correct under concurrency.** Two row locks, each with its own job:
- **The employee's user row** (`SELECT … FOR NO KEY UPDATE`) serializes everything that changes one employee's requests or allowance:
  - the employee's own create, edit and cancel;
  - a validator's allowance change or deactivation of that employee.
  
  Two submissions from the same person therefore run one after the other, and the overlap and balance checks never read stale data.
- **The request row** (`SELECT … FOR UPDATE`): an approval or rejection locks only the request it decides, not the employee row, so two validators can't both decide: the second gets `409 NOT_PENDING`. An edit or cancel takes this lock too, after the employee row.
- A review and the owner's cancel or edit at the same moment end in one of the two serial orders, never a deadlock. `tests/integration/concurrency.test.ts` checks it 15 times per pair. Why the user-row lock is `FOR NO KEY UPDATE` and not `FOR UPDATE` is explained in [`docs/ARCHITECTURE.md` §10](docs/ARCHITECTURE.md#10-concurrency-and-locking).
- If PostgreSQL still aborts a transaction to break a deadlock or a serialization failure, the API answers `409 CONCURRENT_UPDATE` ("try again"), not a 500. Nothing is written in that case.
- The database's exclusion and check constraints are the last line of defence. Their violations are translated into the same API errors.
- The one "overlaps these dates" query is shared (`database/queries.ts`) by the overlap rule, the balance, the calendar and the conflicts panel.

**Dates are strings.**
- Vacation dates are calendar dates, so they stay `YYYY-MM-DD` from the API to the `date` column. The `pg` parser for `date` is overridden so the driver never turns them into time-zone-shifted JS `Date`s.
- "Today" is computed in `APP_TIMEZONE`.
- Working days are counted in two steps:
  1. The weekdays of the range are counted in constant time: full weeks times five, plus at most six leftover days.
  2. The public holidays that fall on a weekday inside the range are subtracted. A binary search finds the first one, so only the holidays inside the range are visited.
  
  A very long range can't block the event loop.
- Dates must fall between 2000 and 2099. This is a technical input bound, not a business rule.

**Pending requests whose start date has passed.** The brief doesn't cover them. The owner can still cancel one but can no longer edit it (rule 3 would refuse its dates anyway). A validator can still approve or reject it, because a late decision is still a decision.

**esbuild-friendly TypeORM.** `cef-build` and `tsx` use esbuild, which does not emit decorator metadata. Every column type is therefore explicit, and migrations are referenced as classes, not globs.

**One start command, safe to repeat.**
- A local start prepares the database before serving (`src/startup.ts`). It runs once per process, before the server listens, never per request.
- The Lambda `handler` does not run it. On AWS the same steps are deploy-time commands (`db:migrate`, `db:sync-holidays`), so a cold start never waits for migrations or a third-party API, and production never gets demo accounts.
- Migrations and seeding run under a PostgreSQL advisory lock, so two processes starting together on a new database both start and do the work once (tested).
- The database scripts (`db:seed`, `db:create` …) are command-line entry points that nothing imports, so they can never run inside the server bundle. A test builds the bundle and starts it twice against a populated database, checking that every row is kept.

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

### Public holidays
- Holidays cover metropolitan France only, in their official French names, under the assumption above. There are no half days, no organization-specific days off, and no per-employee holiday calendar or region (Alsace-Moselle and the overseas departments, which have extra holidays, are not handled).
- A start imports a holiday year only when it is missing; a correction published later arrives with `npm run db:sync-holidays`. On AWS Lambda, holidays must be imported at deploy time (see `docs/ARCHITECTURE.md`); nothing refreshes them automatically.
- With no network at the first start, the holidays stay missing and day counts answer 503 until a sync succeeds. There is no offline copy outside the tests.
- An approved request is not re-checked against the allowance if a holiday correction changes its day count. If a correction removes a holiday, a balance can go below zero; it shows 0 left, and the validator sees it.

### Organization and accounts
- One team and one validator pool: no departments, no per-team calendars, no delegation.
- Validator accounts still come from the seed: employee management covers requesters only, by design.
- There is no password reset or change: a validator sets the initial password when creating the account.
- Account changes (creation, edits, deactivation) are not in the request audit trail, which records vacation requests only.
- Requesters see teammates' names and dates in the calendar (as required), but not their reasons.

### Security
- The JWT is stored in `localStorage`, which an XSS bug could read. An httpOnly cookie with CSRF protection would be safer. There is no refresh token: the session lasts 8 h.
- Reactivating an account makes its existing, unexpired tokens work again (sessions last 8 h).
- No login rate limiting or account lockout. On AWS Lambda this belongs in front of the function (API Gateway throttling or a WAF rule) rather than in process memory.
- **Dependency advisories.** When checked on 23 December 2026, `npm audit` reported advisories only in tooling, none in code that runs in the built apps:
  - Backend: the framework's packaging and deployment tooling, `adm-zip` (one high-severity advisory), `aws-sdk` v2 with its `uuid` (through the `aws-lambda` CLI), and an old `esbuild`. None of them is in the server bundle, which uses the AWS SDK v3 only, for Parameter Store.
  - Frontend: development tooling only (`glob` and `minimatch` under ESLint and `@vue/test-utils`), which doesn't reach the built app.

### Scale and real time
- The employees page loads every requester at once and filters in the browser. That suits a team; a large company would need server-side search and pagination.
- Notifications are polled every 30 s; there are no WebSockets, SSE or e-mails. The dropdown shows the 20 most recent.

### Usability
- "Today" for the past-date rule is the server's `APP_TIMEZONE`. A browser in another time zone can briefly disagree around midnight; the server's answer wins.
- After an action removes the button that opened it (cancelling a request, rejecting from the calendar), keyboard focus returns to the top of the page instead of a nearby element.

### Code and operations
- The frontend types mirror the backend DTOs by hand. Generating them from `root.yaml` would remove that duplication, but needs response schemas in the spec, which only cover inputs and errors today.
- Logging is `console.error` for unexpected errors only; there is no structured logging or request ID.

## How I used AI

I used Claude Code to generate the implementation, automated tests, and documentation, while directing the scope, technical requirements, and improvement process.

After the initial implementation, I requested a critical review focusing on architecture, TypeScript quality, readability, business rules, and edge cases. I then evaluated the recommendations and directed a second improvement round, prioritizing correctness, maintainability, and simplicity over unnecessary abstractions.

### Example of correcting an AI recommendation

During the review, the AI suggested introducing a maximum vacation duration of 60 days to prevent excessively large date ranges from blocking the server.

I challenged this approach because the assignment did not define such a business restriction. Instead, I requested an efficient calculation of working days without iterating over every date in the range.

The resulting implementation counts the weekdays of a range in constant time, then subtracts only the public holidays that fall on weekdays inside it, found with a binary search. It never iterates over every date, and it preserves the original business requirements.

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
  tests/unit             rules, dates, holidays, CSV, route policies, database error mapping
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
docs/screenshots/        the screenshots above
```
