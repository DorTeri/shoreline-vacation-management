import { beforeEach, describe, expect, it } from "vitest";
import { RequestStatus } from "../../src/domain/enums";
import { call } from "../support/api";
import { createRequester, createValidator, insertRequest, resetDatabase, TestUser } from "../support/fixtures";

// Today is Wednesday 10 March 2027 (tests/support/testClock.ts).
describe("Validator overview", () => {
	let alice: TestUser;
	let bob: TestUser;
	let validator: TestUser;

	beforeEach(async () => {
		await resetDatabase();
		alice = await createRequester({ fullName: "Alice A" });
		bob = await createRequester({ fullName: "Bob B", annualAllowance: 20 });
		await createRequester({ fullName: "Gone G", isActive: false });
		validator = await createValidator();
		await insertRequest(alice.user.id, "2027-03-08", "2027-03-12", RequestStatus.APPROVED); // 5 days, covers today
		await insertRequest(alice.user.id, "2027-04-29", "2027-05-04"); // 2 in April + 2 in May
		await insertRequest(bob.user.id, "2027-12-30", "2028-01-04"); // 2 in 2027 + 2 in 2028
		await insertRequest(bob.user.id, "2027-06-01", "2027-06-02", RequestStatus.REJECTED); // never counted
	});

	it("sums the review queue, who is off today, days per month and allowance per person", async () => {
		const res = await call("GET", "/stats/overview", { token: validator.token });
		expect(res.status).toBe(200);
		expect(res.body).toMatchObject({ year: 2027, today: "2027-03-10", pendingCount: 2 });
		expect(typeof res.body.oldestPendingSubmittedAt).toBe("string");
		expect(res.body.offToday).toEqual([{ userId: alice.user.id, userName: "Alice A", endDate: "2027-03-12" }]);

		const months = res.body.months as { month: number; approvedDays: number; pendingDays: number }[];
		expect(months).toHaveLength(12);
		expect(months[2]).toEqual({ month: 3, approvedDays: 5, pendingDays: 0 });
		expect(months[3]).toEqual({ month: 4, approvedDays: 0, pendingDays: 2 });
		expect(months[4]).toEqual({ month: 5, approvedDays: 0, pendingDays: 2 });
		expect(months[5]).toEqual({ month: 6, approvedDays: 0, pendingDays: 0 }); // rejected
		expect(months[11]).toEqual({ month: 12, approvedDays: 0, pendingDays: 2 });

		// Active requesters only, by name; the inactive account and the validator are left out.
		expect(res.body.people).toEqual([
			{
				userId: alice.user.id,
				fullName: "Alice A",
				allowance: 25,
				approvedDays: 5,
				pendingDays: 4,
				remainingDays: 16,
			},
			{
				userId: bob.user.id,
				fullName: "Bob B",
				allowance: 20,
				approvedDays: 0,
				pendingDays: 2,
				remainingDays: 18,
			},
		]);
	});

	it("counts a vacation across New Year in the year asked for", async () => {
		const res = await call("GET", "/stats/overview", { token: validator.token, query: { year: "2028" } });
		expect(res.status).toBe(200);
		expect(res.body.months[0]).toEqual({ month: 1, approvedDays: 0, pendingDays: 2 });
		const bobUsage = res.body.people.find((p: { userId: string }) => p.userId === bob.user.id);
		expect(bobUsage).toMatchObject({ pendingDays: 2, remainingDays: 18 });
		// The queue size does not depend on the year.
		expect(res.body.pendingCount).toBe(2);
	});

	it("rejects a year outside the supported range", async () => {
		const res = await call("GET", "/stats/overview", { token: validator.token, query: { year: "1999" } });
		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("VALIDATION_FAILED");
	});
});
