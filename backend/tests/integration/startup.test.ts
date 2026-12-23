import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDataSource, getDataSource } from "../../src/database/data-source";
import { ensureDatabase } from "../../src/database/ensureDatabase";
import { getEnv } from "../../src/config/env";
import { HolidayYearEntity, UserEntity, VacationRequestEntity } from "../../src/database/entities";
import { RequestStatus } from "../../src/domain/enums";
import { initialize } from "../../src/startup";
import { createRequester, insertRequest, resetDatabase } from "../support/fixtures";
import { clearHolidays, fakeHolidayApi, loadRecordedHolidays } from "../support/holidays";
import { TEST_ENV } from "../support/testEnv";

/** What `npm start` runs before accepting requests, against the test database and a fake holiday API. */
describe("Startup initialization", () => {
	const lines: string[] = [];
	const start = async (options: { fetchImpl?: ReturnType<typeof fakeHolidayApi>; production?: boolean } = {}) =>
		initialize({
			dataSource: await getDataSource(),
			createDatabase: false, // the test database already exists (tests/support/globalSetup.ts)
			fetchImpl: options.fetchImpl ?? fakeHolidayApi(),
			today: "2027-03-10",
			env: { ...TEST_ENV, NODE_ENV: options.production ? "production" : "development" },
			log: (line) => lines.push(line),
		});
	const count = async () => {
		const ds = await getDataSource();
		return {
			users: await ds.getRepository(UserEntity).count(),
			requests: await ds.getRepository(VacationRequestEntity).count(),
			holidayYears: (await ds.getRepository(HolidayYearEntity).find({ order: { year: "ASC" } })).map(
				(y) => y.year,
			),
		};
	};

	beforeEach(async () => {
		lines.length = 0;
		await resetDatabase();
		await clearHolidays();
	});
	afterAll(async () => {
		await resetDatabase();
		await loadRecordedHolidays();
	});

	it("first start on an empty database: adds the demo data and imports this year's and next year's holidays", async () => {
		const api = fakeHolidayApi();
		const report = await start({ fetchImpl: api });
		expect(report.seeded).toBe(true);
		expect(report.migrationsApplied).toEqual([]); // the test schema is already up to date
		expect(report.holidays).toEqual([
			{ year: 2027, status: "synced", holidayCount: 11, changed: true },
			{ year: 2028, status: "synced", holidayCount: 11, changed: true },
		]);
		expect(api.calls).toHaveLength(2);
		expect(await count()).toMatchObject({ users: 5, requests: 9, holidayYears: [2027, 2028] });
		expect(lines).toContain("new database: added the demo data");
	});

	it("a second start changes nothing and does not call the API again", async () => {
		await start();
		const before = await count();
		const api = fakeHolidayApi();
		const report = await start({ fetchImpl: api });
		expect(report.seeded).toBe(false);
		expect(report.holidays).toEqual([
			{ year: 2027, status: "already_synced" },
			{ year: 2028, status: "already_synced" },
		]);
		expect(api.calls).toEqual([]);
		expect(await count()).toEqual(before);
	});

	it("never seeds over existing data: employees, requests and allowances stay as they are", async () => {
		const erin = await createRequester({ annualAllowance: 31 });
		await insertRequest(erin.user.id, "2027-05-03", "2027-05-07", RequestStatus.APPROVED);
		const report = await start();
		expect(report.seeded).toBe(false);
		expect(await count()).toMatchObject({ users: 1, requests: 1 });
		const ds = await getDataSource();
		expect((await ds.getRepository(UserEntity).findOneByOrFail({ id: erin.user.id })).annualAllowance).toBe(31);
		expect(lines).toContain("existing data kept (demo data is only added to an empty database)");
	});

	it("never adds demo accounts in production", async () => {
		const report = await start({ production: true });
		expect(report.seeded).toBe(false);
		expect((await count()).users).toBe(0);
		expect(report.holidays.every((h) => h.status === "synced")).toBe(true);
	});

	it("imports only the missing year when one is already there", async () => {
		await start({ fetchImpl: fakeHolidayApi({ 2028: { status: 503 } }) });
		const api = fakeHolidayApi();
		const report = await start({ fetchImpl: api });
		expect(report.holidays.map((h) => h.status)).toEqual(["already_synced", "synced"]);
		expect(api.calls).toEqual(["https://calendrier.api.gouv.fr/jours-feries/metropole/2028.json"]);
	});

	it("starts even when the holiday API is down, then recovers on a later start", async () => {
		const down = fakeHolidayApi({ 2027: new TypeError("fetch failed"), 2028: new TypeError("fetch failed") });
		const report = await start({ fetchImpl: down });
		expect(report.holidays.map((h) => h.status)).toEqual(["failed", "failed"]);
		expect(report.seeded).toBe(true); // the rest of the startup still happened
		expect((await count()).holidayYears).toEqual([]);
		expect(
			lines.some((l) => l.startsWith("public holidays 2027: FAILED (network error (fetch failed)), none stored")),
		).toBe(true);

		const later = await start();
		expect(later.holidays.map((h) => h.status)).toEqual(["synced", "synced"]);
		expect((await count()).holidayYears).toEqual([2027, 2028]);
	});

	describe("two backends starting at the same moment on a brand-new database", () => {
		const name = `${TEST_ENV.DB_NAME}_startup_race`;
		const admin = () => getDataSource();
		const drop = async () => (await admin()).query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
		beforeEach(drop);
		afterAll(drop);

		it("both create the database without an error, and exactly one of them creates it", async () => {
			const created = await Promise.all([ensureDatabase(name), ensureDatabase(name), ensureDatabase(name)]);
			expect(created.filter(Boolean)).toHaveLength(1);
		});

		it("both start, the schema is migrated once and the demo data is added once", async () => {
			await ensureDatabase(name);
			const env = { ...getEnv(), DB_NAME: name };
			const [a, b] = [createDataSource(env), createDataSource(env)];
			await Promise.all([a.initialize(), b.initialize()]);
			try {
				const run = (dataSource: typeof a) =>
					initialize({
						dataSource,
						createDatabase: false,
						fetchImpl: fakeHolidayApi(),
						today: "2027-03-10",
						env: { ...TEST_ENV, DB_NAME: name, NODE_ENV: "development" },
						log: () => {},
					});
				const reports = await Promise.all([run(a), run(b)]);
				expect(reports.map((r) => r.migrationsApplied.length).sort()).toEqual([0, 5]);
				expect(reports.map((r) => r.seeded).sort()).toEqual([false, true]);
				const [{ users }] = await a.query(`SELECT count(*)::int AS users FROM users`);
				const [{ migrations }] = await a.query(`SELECT count(*)::int AS migrations FROM migrations`);
				expect({ users, migrations }).toEqual({ users: 5, migrations: 5 });
			} finally {
				await Promise.all([a.destroy(), b.destroy()]);
			}
		});
	});
});
