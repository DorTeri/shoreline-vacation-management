import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { EntityManager } from "typeorm";
import { getDataSource } from "../../src/database/data-source";
import { HolidayYearEntity, PublicHolidayEntity } from "../../src/database/entities";
import { RequestStatus } from "../../src/domain/enums";
import { fetchHolidayYear, FetchLike, HOLIDAY_API_URL } from "../../src/services/holidayProvider";
import { HolidayService } from "../../src/services/HolidayService";
import { call } from "../support/api";
import { createRequester, createValidator, insertRequest, resetDatabase, TestUser } from "../support/fixtures";
import { clearHolidays, fakeHolidayApi, loadRecordedHolidays, RECORDED_HOLIDAYS } from "../support/holidays";
import { setToday } from "../support/testClock";

/*
 * Real public holidays of metropolitan France (recorded from the official API), today = Wed 2027-03-10:
 * 2027: Mon 03-29 Easter Monday, Sat 05-01, Thu 05-06 Ascension, Sat 05-08, Mon 05-17 Whit Monday,
 *       Wed 07-14, Sun 08-15, Mon 11-01, Thu 11-11, Sat 12-25.   2028: Sat 01-01, Tue 08-15 ...
 */
describe("Feature: public holidays", () => {
	let alice: TestUser;
	let validator: TestUser;

	beforeEach(async () => {
		await resetDatabase();
		alice = await createRequester({ annualAllowance: 25 });
		validator = await createValidator();
	});

	const submit = (startDate: string, endDate: string, token = alice.token) =>
		call("POST", "/requests", { token, body: { startDate, endDate } });
	const balance = (year: number, token = alice.token) =>
		call("GET", "/me/balance", { token, query: { year: String(year) } });

	describe("Working days", () => {
		it("does not deduct a public holiday on a weekday", async () => {
			// Mon 03-29 (Easter Monday) .. Fri 04-02: 5 weekdays, 1 of them a holiday.
			const res = await submit("2027-03-29", "2027-04-02");
			expect(res.status).toBe(201);
			expect(res.body).toMatchObject({ days: 5, workingDays: 4 });
		});

		it("does not deduct a holiday that falls on a weekend twice", async () => {
			// Mon 05-03 .. Sun 05-09: Ascension on Thursday counts, 8 May on Saturday is already a weekend day.
			const res = await submit("2027-05-03", "2027-05-09");
			expect(res.body).toMatchObject({ days: 7, workingDays: 4 });
		});

		it("handles several holidays in one range", async () => {
			// Mon 05-03 .. Fri 05-21: 15 weekdays, minus Ascension (Thu 05-06) and Whit Monday (05-17).
			const res = await submit("2027-05-03", "2027-05-21");
			expect(res.body).toMatchObject({ days: 19, workingDays: 13 });
		});

		it("a one-day vacation on a holiday deducts nothing", async () => {
			const res = await submit("2027-07-14", "2027-07-14");
			expect(res.status).toBe(201);
			expect(res.body.workingDays).toBe(0);
			expect((await balance(2027)).body).toMatchObject({ pendingDays: 0, remainingDays: 25 });
		});

		it("splits a request crossing New Year, with a holiday on each side's own calendar", async () => {
			setToday("2026-12-20");
			// Mon 2026-12-28 .. Fri 2027-01-08: 4 days in 2026, Fri 2027-01-01 is a holiday, 5 days in 2027.
			const res = await submit("2026-12-28", "2027-01-08");
			expect(res.body).toMatchObject({ days: 12, workingDays: 9 });
			expect((await balance(2026)).body).toMatchObject({ pendingDays: 4, remainingDays: 21 });
			expect((await balance(2027)).body).toMatchObject({ pendingDays: 5, remainingDays: 20 });
		});
	});

	describe("Balance and allowance", () => {
		it("counts pending and approved days without the holidays", async () => {
			const created = await submit("2027-03-29", "2027-04-02"); // 4 days
			await insertRequest(alice.user.id, "2027-05-03", "2027-05-07", RequestStatus.APPROVED); // 4 days (Ascension)
			const before = await balance(2027);
			expect(before.body).toMatchObject({ approvedDays: 4, pendingDays: 4, remainingDays: 17 });
			expect(before.body.months[2]).toEqual({ month: 3, approvedDays: 0, pendingDays: 2 }); // Tue 30, Wed 31
			expect(before.body.months[3]).toEqual({ month: 4, approvedDays: 0, pendingDays: 2 }); // Thu 1, Fri 2
			expect(before.body.months[4]).toEqual({ month: 5, approvedDays: 4, pendingDays: 0 });

			await call("POST", `/requests/${created.body.id}/approve`, { token: validator.token, body: {} });
			expect((await balance(2027)).body).toMatchObject({ approvedDays: 8, pendingDays: 0, remainingDays: 17 });
		});

		it("checks the allowance with holidays on create and on edit", async () => {
			const bob = await createRequester({ annualAllowance: 4 });
			// 5 weekdays but Easter Monday is free: exactly the allowance.
			const created = await submit("2027-03-29", "2027-04-02", bob.token);
			expect(created.status).toBe(201);

			// Tue 03-30 .. Mon 04-05 has no holiday: 5 days, more than the 4 allowed.
			const tooLong = await call("PUT", `/requests/${created.body.id}`, {
				token: bob.token,
				body: { startDate: "2027-03-30", endDate: "2027-04-05" },
			});
			expect(tooLong.status).toBe(422);
			expect(tooLong.body.error).toMatchObject({
				code: "INSUFFICIENT_BALANCE",
				details: { year: 2027, requested: 5, remaining: 4 },
			});

			// Fri 03-26 .. Thu 04-01 crosses Easter Monday: 4 days, accepted.
			const moved = await call("PUT", `/requests/${created.body.id}`, {
				token: bob.token,
				body: { startDate: "2027-03-26", endDate: "2027-04-01" },
			});
			expect(moved.status).toBe(200);
			expect(moved.body.workingDays).toBe(4);
		});

		it("checks an employee's new allowance against days counted without holidays", async () => {
			await insertRequest(alice.user.id, "2027-03-29", "2027-04-02", RequestStatus.APPROVED); // 4 days
			const setAllowance = (n: number) =>
				call("PUT", `/employees/${alice.user.id}`, {
					token: validator.token,
					body: { fullName: alice.user.fullName, email: alice.user.email, annualAllowance: n },
				});
			const tooLow = await setAllowance(3);
			expect(tooLow.status).toBe(422);
			expect(tooLow.body.error.details).toMatchObject({ year: 2027, reservedDays: 4 });
			expect((await setAllowance(4)).status).toBe(200);
		});
	});

	describe("Request form breakdown (GET /requests/preview)", () => {
		it("shows calendar days, weekend days, holidays, deducted days and what is left", async () => {
			setToday("2028-08-01");
			// The README example: Mon 2028-08-14 vacation, Tue 08-15 Assumption, Wed 08-16 vacation.
			const res = await call("GET", "/requests/preview", {
				token: alice.token,
				query: { startDate: "2028-08-14", endDate: "2028-08-16" },
			});
			expect(res.status).toBe(200);
			expect(res.body).toEqual({
				startDate: "2028-08-14",
				endDate: "2028-08-16",
				calendarDays: 3,
				weekendDays: 0,
				holidays: [{ date: "2028-08-15", name: "Assomption" }],
				deductedDays: 2,
				years: [{ year: 2028, allowance: 25, usedDays: 0, deductedDays: 2, remainingAfter: 23 }],
			});
		});

		it("lists only weekday holidays and leaves the edited request out of the used days", async () => {
			const created = await submit("2027-05-03", "2027-05-07"); // 4 days
			const res = await call("GET", "/requests/preview", {
				token: alice.token,
				query: { startDate: "2027-05-01", endDate: "2027-05-09", excludeId: created.body.id },
			});
			expect(res.body).toMatchObject({
				calendarDays: 9,
				weekendDays: 4,
				holidays: [{ date: "2027-05-06", name: "Ascension" }], // 1 May and 8 May are Saturdays
				deductedDays: 4,
				years: [{ year: 2027, usedDays: 0, remainingAfter: 21 }],
			});
			const counted = await call("GET", "/requests/preview", {
				token: alice.token,
				query: { startDate: "2027-05-10", endDate: "2027-05-10" },
			});
			expect(counted.body.years[0]).toMatchObject({ usedDays: 4, deductedDays: 1, remainingAfter: 20 });
		});

		it("is for requesters, and validates the range like a submission", async () => {
			const query = { startDate: "2027-05-03", endDate: "2027-05-07" };
			expect((await call("GET", "/requests/preview", { token: validator.token, query })).status).toBe(403);
			const reversed = await call("GET", "/requests/preview", {
				token: alice.token,
				query: { startDate: "2027-05-07", endDate: "2027-05-03" },
			});
			expect(reversed.status).toBe(422);
			expect((await call("GET", "/requests/preview", { token: alice.token, query: {} })).status).toBe(400);
		});
	});

	describe("Team calendar", () => {
		it("returns the holidays of the range, weekends included, and holiday-aware request days", async () => {
			await insertRequest(alice.user.id, "2027-05-03", "2027-05-07", RequestStatus.APPROVED);
			const res = await call("GET", "/calendar", {
				token: validator.token,
				query: { from: "2027-04-26", to: "2027-06-06" },
			});
			expect(res.status).toBe(200);
			expect(res.body.holidays).toEqual([
				{ date: "2027-05-01", name: "1er mai" },
				{ date: "2027-05-06", name: "Ascension" },
				{ date: "2027-05-08", name: "8 mai" },
				{ date: "2027-05-17", name: "Lundi de Pentecôte" },
			]);
			expect(res.body.missingHolidayYears).toEqual([]);
			expect(res.body.entries[0]).toMatchObject({ days: 5, workingDays: 4 });

			// Requesters see the same holidays.
			const mine = await call("GET", "/calendar", {
				token: alice.token,
				query: { from: "2027-07-01", to: "2027-07-31" },
			});
			expect(mine.body.holidays).toEqual([{ date: "2027-07-14", name: "14 juillet" }]);
		});

		it("lists a request's holidays in its details", async () => {
			const created = await submit("2027-03-29", "2027-04-02");
			const res = await call("GET", `/requests/${created.body.id}`, { token: validator.token });
			expect(res.body).toMatchObject({
				workingDays: 4,
				holidays: [{ date: "2027-03-29", name: "Lundi de Pâques" }],
			});
		});
	});

	describe("Years without holiday data", () => {
		it("refuses to count days in a year that is not synchronized, instead of assuming no holidays", async () => {
			// 2029 is not in the test data: the app must not treat it as a year without holidays.
			const create = await submit("2029-03-05", "2029-03-09");
			expect(create.status).toBe(503);
			expect(create.body.error).toMatchObject({ code: "HOLIDAYS_UNAVAILABLE", details: { years: [2029] } });
			expect(create.body.error.message).toContain("2029");

			const preview = await call("GET", "/requests/preview", {
				token: alice.token,
				query: { startDate: "2029-03-05", endDate: "2029-03-09" },
			});
			expect(preview.status).toBe(503);
			// Nothing to count yet: an empty 2029 balance needs no holidays.
			expect((await balance(2029)).body).toMatchObject({ approvedDays: 0, remainingDays: 25 });
		});

		it("still lists such requests, with the day count shown as unknown", async () => {
			await insertRequest(alice.user.id, "2029-03-05", "2029-03-09", RequestStatus.APPROVED);
			await insertRequest(alice.user.id, "2027-05-03", "2027-05-07", RequestStatus.PENDING);
			const mine = await call("GET", "/requests/mine", { token: alice.token });
			expect(mine.status).toBe(200);
			expect(mine.body.map((r: { workingDays: number | null }) => r.workingDays).sort()).toEqual([4, null]);

			const calendar = await call("GET", "/calendar", {
				token: alice.token,
				query: { from: "2029-03-01", to: "2029-03-31" },
			});
			expect(calendar.status).toBe(200);
			expect(calendar.body).toMatchObject({ holidays: [], missingHolidayYears: [2029] });
			expect(calendar.body.entries[0].workingDays).toBeNull();

			// Totals that include the 2029 request cannot be computed...
			expect((await balance(2029)).status).toBe(503);
			const overview = await call("GET", "/stats/overview", { token: validator.token, query: { year: "2029" } });
			expect(overview.status).toBe(503);
			// ...but a year that is synchronized keeps working: the 2027 balance ignores the 2029 request.
			expect((await balance(2027)).body).toMatchObject({ pendingDays: 4 });
		});

		it("lets a validator change an allowance only when the years it must check are known", async () => {
			await insertRequest(alice.user.id, "2029-03-05", "2029-03-09", RequestStatus.APPROVED);
			const res = await call("PUT", `/employees/${alice.user.id}`, {
				token: validator.token,
				body: { fullName: alice.user.fullName, email: alice.user.email, annualAllowance: 20 },
			});
			expect(res.status).toBe(503);
			expect(res.body.error.details.years).toEqual([2029]);
		});
	});
});

describe("Holiday synchronization", () => {
	let service: HolidayService;
	const stored = async (year: number) => {
		const ds = await getDataSource();
		return ds
			.getRepository(PublicHolidayEntity)
			.createQueryBuilder("h")
			.where("EXTRACT(YEAR FROM h.date) = :year", { year })
			.orderBy("h.date")
			.getMany();
	};
	const syncedYears = async () =>
		(await (await getDataSource()).getRepository(HolidayYearEntity).find()).map((y) => y.year);

	beforeEach(async () => {
		service = new HolidayService(await getDataSource());
		await clearHolidays();
	});
	afterAll(() => loadRecordedHolidays());

	it("imports a year from the official API's answer, and running it again changes nothing", async () => {
		const api = fakeHolidayApi();
		expect(await service.sync([2027], api)).toEqual([
			{ year: 2027, status: "synced", holidayCount: 11, changed: true },
		]);
		expect(api.calls).toEqual([`${HOLIDAY_API_URL}/metropole/2027.json`]);
		const first = await stored(2027);
		expect(first.map((h) => [h.date, h.name])).toEqual(Object.entries(RECORDED_HOLIDAYS[2027]));

		expect(await service.sync([2027, 2027], api)).toEqual([
			{ year: 2027, status: "synced", holidayCount: 11, changed: false },
		]);
		expect(await stored(2027)).toEqual(first);
		expect(await syncedYears()).toEqual([2027]);
	});

	it("replaces a year as a whole when the provider corrects it", async () => {
		await service.sync([2027], fakeHolidayApi());
		const corrected = { "2027-01-01": "1er janvier", "2027-07-14": "Fête nationale" };
		const result = await service.sync([2027], fakeHolidayApi({ 2027: { status: 200, body: corrected } }));
		expect(result[0]).toMatchObject({ status: "synced", holidayCount: 2, changed: true });
		expect((await stored(2027)).map((h) => h.name)).toEqual(["1er janvier", "Fête nationale"]);
	});

	it("keeps the stored holidays when the API is unreachable or answers with an error", async () => {
		await service.sync([2027, 2028], fakeHolidayApi());
		const before = await stored(2027);

		const results = await service.sync(
			[2027, 2028],
			fakeHolidayApi({ 2027: new TypeError("fetch failed"), 2028: { status: 500 } }),
		);
		expect(results).toEqual([
			{ year: 2027, status: "failed", keptCount: 11, reason: "network error (fetch failed)" },
			{ year: 2028, status: "failed", keptCount: 11, reason: "the provider answered HTTP 500" },
		]);
		expect(await stored(2027)).toEqual(before);
		expect(await syncedYears()).toEqual([2027, 2028]);
	});

	it("rejects an invalid answer before saving anything", async () => {
		const invalid: Record<string, unknown> = {
			"a list": [{ date: "2027-01-01", name: "1er janvier" }],
			"another year's date": { "2026-12-25": "Jour de Noël" },
			"an empty name": { "2027-01-01": " " },
			"no holidays at all": {},
			"not a date": { "2027-02-30": "Nope" },
		};
		for (const [label, body] of Object.entries(invalid)) {
			const [result] = await service.sync([2027], fakeHolidayApi({ 2027: { status: 200, body } }));
			expect(result.status, label).toBe("failed");
		}
		// An HTML error page instead of JSON (what a misconfigured proxy would send).
		const [html] = await service.sync([2027], fakeHolidayApi({ 2027: { status: 200 } }));
		expect(html).toMatchObject({ status: "failed", reason: "the response is not valid JSON" });

		expect(await stored(2027)).toEqual([]);
		expect(await syncedYears()).toEqual([]);
	});

	it("marks a year the provider does not publish as not covered, not as a year without holidays", async () => {
		// The real API answers 404 outside about 20 years back and 5 ahead (checked: 2032 is a 404).
		const results = await service.sync([2032], fakeHolidayApi());
		expect(results).toEqual([{ year: 2032, status: "not_covered", keptCount: 0 }]);
		expect(await syncedYears()).toEqual([]);
	});

	it("gives up on a provider that does not answer in time", async () => {
		const hanging: FetchLike = (_url, { signal }) =>
			new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
		await expect(fetchHolidayYear(2027, hanging, 50)).rejects.toThrow("no answer within 0.05s");
	});

	describe("a balance read while a year is imported for the first time", () => {
		afterAll(() => loadRecordedHolidays());

		it("sees the year either missing or complete, never 'synced' without its holidays", async () => {
			await clearHolidays();
			const ds = await getDataSource();
			const importer = new HolidayService(ds, fakeHolidayApi());
			const reader = new HolidayService(ds);
			// Commit the whole 2027 import exactly between the calendar's first and second query.
			let imported = false;
			const manager = new Proxy(ds.manager, {
				get(target, prop, receiver) {
					if (prop !== "getRepository") return Reflect.get(target, prop, receiver);
					return (entity: Parameters<EntityManager["getRepository"]>[0]) => {
						const repo = target.getRepository(entity);
						return new Proxy(repo, {
							get(r, p, rr) {
								if (p !== "find") return Reflect.get(r, p, rr);
								return async (...args: Parameters<typeof repo.find>) => {
									const rows = await repo.find(...args);
									if (!imported) {
										imported = true;
										await importer.sync([2027]);
									}
									return rows;
								};
							},
						});
					};
				},
			}) as EntityManager;

			const calendar = await reader.calendar("2027-05-03", "2027-05-07", manager);
			expect(imported).toBe(true);
			// 2027 was not synced when the read started: the calendar must say so (503 upstream), not count
			// Labour Day week as five working days with no holidays.
			expect(calendar.missingYears("2027-05-03", "2027-05-07")).toEqual([2027]);
			expect((await reader.calendar("2027-05-03", "2027-05-07")).workingDays("2027-05-03", "2027-05-07")).toBe(4);
		});
	});
});
