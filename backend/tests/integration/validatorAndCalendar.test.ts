import { beforeEach, describe, expect, it } from "vitest";
import { RequestStatus } from "../../src/domain/enums";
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

	it("validates list query parameters", async () => {
		const res = await call("GET", "/requests", { token: validator.token, query: { status: "MAYBE", pageSize: "1000" } });
		expect(res.status).toBe(400);
		expect(res.body.error.details.fields.map((f: { field: string }) => f.field).sort()).toEqual(["pageSize", "status"]);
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
		const lines = res.raw.trim().split("\r\n");
		expect(lines).toHaveLength(3); // header + 2 pending
		expect(lines[1]).toContain('"PENDING"');
	});

	it("shows teammates who are off on the same dates", async () => {
		const bobs = await call("GET", "/requests", { token: validator.token, query: { userId: bob.user.id, status: "PENDING" } });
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
			const asAlice = await call("GET", "/calendar", { token: alice.token, query: { from: day(45), to: day(60) } });
			expect(asAlice.body.entries[0]).toMatchObject({ userName: "Bob B", days: 3, status: "APPROVED", isMine: false, reason: null });
		});

		it("is available to validators", async () => {
			const res = await call("GET", "/calendar", { token: validator.token, query: { from: day(0), to: day(40) } });
			expect(res.status).toBe(200);
			expect(res.body.entries).toHaveLength(3);
		});

		it("validates the range", async () => {
			const backwards = await call("GET", "/calendar", { token: alice.token, query: { from: day(10), to: day(1) } });
			const tooLong = await call("GET", "/calendar", { token: alice.token, query: { from: day(0), to: day(200) } });
			const missing = await call("GET", "/calendar", { token: alice.token });
			expect([backwards.status, tooLong.status, missing.status]).toEqual([422, 422, 400]);
		});
	});
});
