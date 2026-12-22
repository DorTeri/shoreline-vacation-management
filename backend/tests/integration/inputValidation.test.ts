import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { createRequester, resetDatabase, TestUser } from "../support/fixtures";

describe("Input validation", () => {
	let alice: TestUser;

	beforeEach(async () => {
		await resetDatabase();
		alice = await createRequester();
	});

	it("refuses dates outside the supported years with a field error", async () => {
		const res = await call("POST", "/requests", {
			token: alice.token,
			body: { startDate: "2030-01-01", endDate: "9999-12-31" },
		});
		expect(res.status).toBe(400);
		expect(res.body.error.details.fields).toEqual([
			{ field: "endDate", message: "Must be between 2000 and 2099." },
		]);
	});

	it("refuses unknown body fields instead of ignoring them", async () => {
		const res = await call("POST", "/requests", {
			token: alice.token,
			body: { startDate: "2030-01-07", endDate: "2030-01-07", status: "APPROVED" },
		});
		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("VALIDATION_FAILED");
		expect(res.body.error.details.fields).toEqual([{ field: "(root)", message: 'Unrecognized key: "status"' }]);
	});

	it("reports a malformed date once, without the range message", async () => {
		const res = await call("GET", "/calendar", {
			token: alice.token,
			query: { from: "2027-02-30", to: "2027-03-01" },
		});
		expect(res.status).toBe(400);
		expect(res.body.error.details.fields).toEqual([
			{ field: "from", message: "Must be a valid date in YYYY-MM-DD format." },
		]);
	});

	it("answers a decades-long request quickly (the balance check does not walk every day)", async () => {
		const startedAt = performance.now();
		const res = await call("POST", "/requests", {
			token: alice.token,
			body: { startDate: "2027-04-01", endDate: "2028-12-31" },
		});
		expect(res.status).toBe(422);
		expect(res.body.error.code).toBe("INSUFFICIENT_BALANCE");
		expect(performance.now() - startedAt).toBeLessThan(1000);

		// Years without public holiday data are refused, never counted as "no holidays".
		const unknown = await call("POST", "/requests", {
			token: alice.token,
			body: { startDate: "2030-01-01", endDate: "2099-12-31" },
		});
		expect(unknown.status).toBe(503);
		expect(unknown.body.error.code).toBe("HOLIDAYS_UNAVAILABLE");
		expect(unknown.body.error.details.years).toHaveLength(70);
		expect(performance.now() - startedAt).toBeLessThan(2000);
	});
});
