import { beforeEach, describe, expect, it } from "vitest";
import { getDataSource } from "../../src/database/data-source";
import { VacationRequestEntity } from "../../src/database/entities";
import { RequestStatus } from "../../src/domain/enums";
import { EXPORT_LIMIT } from "../../src/services/VacationRequestService";
import { call } from "../support/api";
import { createRequester, createValidator, day, insertRequest, resetDatabase, TestUser } from "../support/fixtures";

describe("Validator list, export and calendar", () => {
	let alice: TestUser;
	let bob: TestUser;
	let validator: TestUser;

	beforeEach(async () => {
		await resetDatabase();
		alice = await createRequester({ fullName: "Alice A" });
		bob = await createRequester({ fullName: "Bob B" });
		validator = await createValidator();
		await insertRequest(alice.user.id, day(2), day(3), RequestStatus.APPROVED);
		await insertRequest(alice.user.id, day(10), day(11), RequestStatus.PENDING);
		await insertRequest(alice.user.id, day(20), day(21), RequestStatus.REJECTED);
		await insertRequest(bob.user.id, day(3), day(4), RequestStatus.PENDING);
		await insertRequest(bob.user.id, day(30), day(31), RequestStatus.CANCELLED);
	});

	it("lists all requests with filters and pagination", async () => {
		const all = await call("GET", "/requests", { token: validator.token, query: { pageSize: "2", page: "2" } });
		expect(all.status).toBe(200);
		expect(all.body).toMatchObject({ total: 5, page: 2, pageSize: 2, totalPages: 3 });
		expect(all.body.items).toHaveLength(2);

		const pending = await call("GET", "/requests", { token: validator.token, query: { status: "PENDING" } });
		expect(pending.body.total).toBe(2);
		expect(pending.body.items.every((r: { status: string }) => r.status === "PENDING")).toBe(true);

		const bobPending = await call("GET", "/requests", {
			token: validator.token,
			query: { status: "PENDING", userId: bob.user.id },
		});
		expect(bobPending.body.total).toBe(1);
		expect(bobPending.body.items[0].user.fullName).toBe("Bob B");
	});

	it("pages without duplicates or gaps when rows share a creation timestamp", async () => {
		const ds = await getDataSource();
		// Twelve rows with the very same created_at: the worst case for ordering.
		const createdAt = new Date("2026-06-01T10:00:00Z");
		const repo = ds.getRepository(VacationRequestEntity);
		for (let i = 0; i < 12; i++) {
			await repo.insert({
				userId: bob.user.id,
				startDate: day(40 + i * 2),
				endDate: day(40 + i * 2),
				status: RequestStatus.PENDING,
				createdAt,
			});
		}

		const seen: string[] = [];
		for (let page = 1; page <= 5; page++) {
			const res = await call("GET", "/requests", {
				token: validator.token,
				query: { pageSize: "4", page: String(page) },
			});
			seen.push(...res.body.items.map((r: { id: string }) => r.id));
		}
		expect(seen).toHaveLength(17);
		expect(new Set(seen).size).toBe(17);
		// The 12 tied rows come back in a defined order (id descending), not whatever the planner picks.
		const tied = await ds
			.getRepository(VacationRequestEntity)
			.find({ where: { userId: bob.user.id, status: RequestStatus.PENDING } });
		const tiedIds = new Set(tied.filter((r) => r.startDate >= day(40)).map((r) => r.id));
		const tiedInListOrder = seen.filter((id) => tiedIds.has(id));
		expect(tiedInListOrder).toEqual([...tiedInListOrder].sort().reverse());
	});

	it("validates list query parameters", async () => {
		const res = await call("GET", "/requests", {
			token: validator.token,
			query: { status: "MAYBE", pageSize: "1000" },
		});
		expect(res.status).toBe(400);
		expect(res.body.error.details.fields.map((f: { field: string }) => f.field).sort()).toEqual([
			"pageSize",
			"status",
		]);
	});

	describe("Sorting the list", () => {
		type Row = { id: string; startDate: string; status: string; user: { fullName: string } };
		const list = async (query: Record<string, string>) => {
			const res = await call("GET", "/requests", { token: validator.token, query: { pageSize: "50", ...query } });
			expect(res.status).toBe(200);
			return res.body.items as Row[];
		};

		it("sorts by employee name, then by start date", async () => {
			const asc = await list({ sort: "employee", order: "asc" });
			expect(asc.map((r) => r.user.fullName)).toEqual(["Alice A", "Alice A", "Alice A", "Bob B", "Bob B"]);
			expect(asc.slice(0, 3).map((r) => r.startDate)).toEqual([day(2), day(10), day(20)]);

			const desc = await list({ sort: "employee", order: "desc" });
			expect(desc.map((r) => r.user.fullName)).toEqual(["Bob B", "Bob B", "Alice A", "Alice A", "Alice A"]);
		});

		it("sorts by vacation dates in both directions", async () => {
			const asc = await list({ sort: "startDate", order: "asc" });
			expect(asc.map((r) => r.startDate)).toEqual([day(2), day(3), day(10), day(20), day(30)]);
			const desc = await list({ sort: "startDate", order: "desc" });
			expect(desc.map((r) => r.startDate)).toEqual([day(30), day(20), day(10), day(3), day(2)]);
		});

		it("sorts by status in workflow order, pending first", async () => {
			const asc = await list({ sort: "status", order: "asc" });
			expect(asc.map((r) => r.status)).toEqual(["PENDING", "PENDING", "APPROVED", "REJECTED", "CANCELLED"]);
			// Ties are ordered by start date.
			expect(asc.slice(0, 2).map((r) => r.startDate)).toEqual([day(3), day(10)]);
			const desc = await list({ sort: "status", order: "desc" });
			expect(desc.map((r) => r.status)).toEqual(["CANCELLED", "REJECTED", "APPROVED", "PENDING", "PENDING"]);
		});

		it("keeps filters and pagination while sorting", async () => {
			const alicePage = await call("GET", "/requests", {
				token: validator.token,
				query: { userId: alice.user.id, sort: "startDate", order: "asc", pageSize: "2", page: "2" },
			});
			expect(alicePage.body).toMatchObject({ total: 3, page: 2, totalPages: 2 });
			expect(alicePage.body.items.map((r: Row) => r.startDate)).toEqual([day(20)]);
		});

		it("pages a sorted list without duplicates or gaps", async () => {
			const seen: string[] = [];
			for (let page = 1; page <= 3; page++) {
				const res = await call("GET", "/requests", {
					token: validator.token,
					query: { sort: "employee", order: "asc", pageSize: "2", page: String(page) },
				});
				seen.push(...res.body.items.map((r: Row) => r.id));
			}
			expect(seen).toHaveLength(5);
			expect(new Set(seen).size).toBe(5);
		});

		it("refuses an unknown sort column or order", async () => {
			const res = await call("GET", "/requests", {
				token: validator.token,
				query: { sort: "reason; DROP TABLE users", order: "sideways" },
			});
			expect(res.status).toBe(400);
			expect(res.body.error.details.fields.map((f: { field: string }) => f.field).sort()).toEqual([
				"order",
				"sort",
			]);
		});
	});

	it("lists only my own requests for a requester", async () => {
		const res = await call("GET", "/requests/mine", { token: bob.token });
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(2);
		const approvedOnly = await call("GET", "/requests/mine", { token: alice.token, query: { status: "APPROVED" } });
		expect(approvedOnly.body).toHaveLength(1);
	});

	it("exports the filtered list as CSV", async () => {
		const res = await call("GET", "/requests/export", { token: validator.token, query: { status: "PENDING" } });
		expect(res.status).toBe(200);
		expect(res.headers["Content-Type"]).toContain("text/csv");
		expect(res.headers["Access-Control-Allow-Origin"]).toBeDefined(); // framework CORS headers kept
		const lines = res.raw.trim().split("\r\n");
		expect(lines).toHaveLength(3); // header + 2 pending
		expect(lines[1]).toContain('"PENDING"');
	});

	it("refuses an export above the limit instead of cutting it silently", async () => {
		const ds = await getDataSource();
		await ds.query(
			`INSERT INTO vacation_requests (user_id, start_date, end_date, status)
			 SELECT $1, DATE '2030-01-01' + n, DATE '2030-01-01' + n, 'CANCELLED' FROM generate_series(1, $2::int) AS n`,
			[bob.user.id, EXPORT_LIMIT + 1],
		);
		const res = await call("GET", "/requests/export", { token: validator.token, query: { status: "CANCELLED" } });
		expect(res.status).toBe(422);
		expect(res.body.error).toMatchObject({ code: "EXPORT_TOO_LARGE", details: { limit: EXPORT_LIMIT } });
	});

	it("shows teammates who are off on the same dates", async () => {
		const bobs = await call("GET", "/requests", {
			token: validator.token,
			query: { userId: bob.user.id, status: "PENDING" },
		});
		const res = await call("GET", `/requests/${bobs.body.items[0].id}/conflicts`, { token: validator.token });
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(1);
		expect(res.body[0]).toMatchObject({ user: { fullName: "Alice A" }, status: "APPROVED" });
	});

	describe("Team calendar", () => {
		it("returns pending and approved vacations overlapping the range, never rejected or cancelled", async () => {
			const res = await call("GET", "/calendar", { token: alice.token, query: { from: day(0), to: day(40) } });
			expect(res.status).toBe(200);
			const statuses = res.body.entries.map((e: { status: string }) => e.status).sort();
			expect(statuses).toEqual(["APPROVED", "PENDING", "PENDING"]);
		});

		it("includes vacations that only touch the edges of the range", async () => {
			const res = await call("GET", "/calendar", { token: alice.token, query: { from: day(4), to: day(10) } });
			const starts = res.body.entries.map((e: { startDate: string }) => e.startDate).sort();
			expect(starts).toEqual([day(3), day(10)]);
		});

		it("gives name, dates, number of days and status, and hides other people's reasons from requesters", async () => {
			await insertRequest(bob.user.id, day(50), day(52), RequestStatus.APPROVED);
			const asAlice = await call("GET", "/calendar", {
				token: alice.token,
				query: { from: day(45), to: day(60) },
			});
			expect(asAlice.body.entries[0]).toMatchObject({
				userName: "Bob B",
				days: 3,
				status: "APPROVED",
				isMine: false,
				reason: null,
			});
		});

		it("is available to validators", async () => {
			const res = await call("GET", "/calendar", {
				token: validator.token,
				query: { from: day(0), to: day(40) },
			});
			expect(res.status).toBe(200);
			expect(res.body.entries).toHaveLength(3);
		});

		it("accepts exactly 93 days and refuses 94", async () => {
			const ok = await call("GET", "/calendar", { token: alice.token, query: { from: day(0), to: day(92) } });
			const tooLong = await call("GET", "/calendar", {
				token: alice.token,
				query: { from: day(0), to: day(93) },
			});
			expect(ok.status).toBe(200);
			expect(tooLong.status).toBe(422);
			expect(tooLong.body.error.code).toBe("RANGE_TOO_LARGE");
		});

		it("accepts a one-day range", async () => {
			const res = await call("GET", "/calendar", { token: alice.token, query: { from: day(3), to: day(3) } });
			expect(res.status).toBe(200);
			expect(res.body.entries.map((e: { startDate: string }) => e.startDate).sort()).toEqual([day(2), day(3)]);
		});

		it("validates the range", async () => {
			const backwards = await call("GET", "/calendar", {
				token: alice.token,
				query: { from: day(10), to: day(1) },
			});
			const tooLong = await call("GET", "/calendar", {
				token: alice.token,
				query: { from: day(0), to: day(200) },
			});
			const missing = await call("GET", "/calendar", { token: alice.token });
			expect([backwards.status, tooLong.status, missing.status]).toEqual([422, 422, 400]);
		});
	});
});
