import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../src/domain/dates";
import { RequestStatus } from "../../src/domain/enums";
import { call } from "../support/api";
import { createRequester, createValidator, insertRequest, monday, resetDatabase, TestUser } from "../support/fixtures";
import { setToday } from "../support/testClock";

describe("My features", () => {
	let alice: TestUser;
	let validator: TestUser;

	beforeEach(async () => {
		await resetDatabase();
		alice = await createRequester({ annualAllowance: 10 });
		validator = await createValidator();
	});

	describe("Leave balance", () => {
		it("refuses a request that exceeds the yearly allowance (working days only)", async () => {
			// monday(2) is Easter Monday 2027-03-29, a public holiday: this test is about something else.
			const mon = monday(3);
			// Mon..next Fri = 10 working days: uses the whole allowance.
			expect(
				(
					await call("POST", "/requests", {
						token: alice.token,
						body: { startDate: mon, endDate: addDays(mon, 11) },
					})
				).status,
			).toBe(201);

			const nextMon = addDays(mon, 14);
			const tooMuch = await call("POST", "/requests", {
				token: alice.token,
				body: { startDate: nextMon, endDate: nextMon },
			});
			expect(tooMuch.status).toBe(422);
			expect(tooMuch.body.error).toMatchObject({
				code: "INSUFFICIENT_BALANCE",
				details: { year: 2027, requested: 1, remaining: 0, allowance: 10 },
			});

			const weekend = addDays(mon, 19); // Saturday: costs nothing
			const sat = await call("POST", "/requests", {
				token: alice.token,
				body: { startDate: weekend, endDate: addDays(weekend, 1) },
			});
			expect(sat.status).toBe(201);
			expect(sat.body.workingDays).toBe(0);
		});

		it("reports approved, pending and remaining days", async () => {
			// monday(2) is Easter Monday 2027-03-29, a public holiday: this test is about something else.
			const mon = monday(3);
			await insertRequest(alice.user.id, mon, addDays(mon, 1), RequestStatus.APPROVED); // 2 days
			await insertRequest(alice.user.id, addDays(mon, 7), addDays(mon, 9), RequestStatus.PENDING); // 3 days
			await insertRequest(alice.user.id, addDays(mon, 14), addDays(mon, 18), RequestStatus.REJECTED); // ignored
			const res = await call("GET", "/me/balance", { token: alice.token });
			expect(res.status).toBe(200);
			expect(res.body).toMatchObject({
				year: 2027,
				allowance: 10,
				approvedDays: 2,
				pendingDays: 3,
				remainingDays: 5,
			});
			// The same days per month, for the chart on "My requests" (April 2027).
			expect(res.body.months[3]).toEqual({ month: 4, approvedDays: 2, pendingDays: 3 });
			expect(res.body.months).toHaveLength(12);
		});

		it("splits a request across New Year between the two yearly balances", async () => {
			setToday("2027-12-20");
			// Mon 2027-12-27 .. Fri 2028-01-07: 5 working days in each year.
			const created = await call("POST", "/requests", {
				token: alice.token,
				body: { startDate: "2027-12-27", endDate: "2028-01-07" },
			});
			expect(created.status).toBe(201);
			expect(created.body.workingDays).toBe(10);

			const y2027 = await call("GET", "/me/balance", { token: alice.token, query: { year: "2027" } });
			const y2028 = await call("GET", "/me/balance", { token: alice.token, query: { year: "2028" } });
			expect(y2027.body).toMatchObject({ pendingDays: 5, remainingDays: 5 });
			expect(y2028.body).toMatchObject({ pendingDays: 5, remainingDays: 5 });
			const defaultYear = await call("GET", "/me/balance", { token: alice.token });
			expect(defaultYear.body.year).toBe(2027);
		});

		it("checks the balance of the year a request falls in, on create and on edit", async () => {
			setToday("2027-12-20");
			// 2027: 8 working days already used. 2028 is untouched.
			await insertRequest(alice.user.id, "2027-12-13", "2027-12-22", RequestStatus.APPROVED);
			const pending = await call("POST", "/requests", {
				token: alice.token,
				body: { startDate: "2028-01-03", endDate: "2028-01-04" },
			});
			expect(pending.status).toBe(201);

			// Moving it into 2027 needs 3 days there, only 2 remain.
			const moved = await call("PUT", `/requests/${pending.body.id}`, {
				token: alice.token,
				body: { startDate: "2027-12-27", endDate: "2027-12-29" },
			});
			expect(moved.status).toBe(422);
			expect(moved.body.error).toMatchObject({
				code: "INSUFFICIENT_BALANCE",
				details: { year: 2027, requested: 3, remaining: 2 },
			});

			// The edited request's own days are not counted against itself.
			const within = await call("PUT", `/requests/${pending.body.id}`, {
				token: alice.token,
				body: { startDate: "2028-01-03", endDate: "2028-01-14" },
			});
			expect(within.status).toBe(200);
			expect(within.body.workingDays).toBe(10);
		});
	});

	describe("Request history and notifications", () => {
		it("records every transition and notifies the right people", async () => {
			const mon = monday(2);
			const created = await call("POST", "/requests", {
				token: alice.token,
				body: { startDate: mon, endDate: mon, reason: "Dentist" },
			});
			const id = created.body.id;
			await call("PUT", `/requests/${id}`, {
				token: alice.token,
				body: { startDate: addDays(mon, 1), endDate: addDays(mon, 1) },
			});

			// Validator was told about the submission and the change.
			const validatorInbox = await call("GET", "/notifications", { token: validator.token });
			expect(validatorInbox.body.unreadCount).toBe(2);
			expect(validatorInbox.body.items.map((n: { type: string }) => n.type)).toEqual([
				"REQUEST_UPDATED",
				"REQUEST_SUBMITTED",
			]);

			await call("POST", `/requests/${id}/reject`, { token: validator.token, body: { comment: "Audit week" } });

			const detail = await call("GET", `/requests/${id}`, { token: alice.token });
			expect(detail.status).toBe(200);
			expect(detail.body.history.map((h: { action: string }) => h.action)).toEqual([
				"SUBMITTED",
				"UPDATED",
				"REJECTED",
			]);
			const tue = addDays(mon, 1);
			expect(detail.body.history[1].comment).toBe(
				`Dates changed from ${mon} → ${mon} to ${tue} → ${tue}; Reason changed`,
			);
			expect(detail.body.history[2]).toMatchObject({
				comment: "Audit week",
				actor: { id: validator.user.id },
				toStatus: "REJECTED",
			});

			// Alice was told about the decision, with the reason.
			const inbox = await call("GET", "/notifications", { token: alice.token });
			expect(inbox.body.unreadCount).toBe(1);
			expect(inbox.body.items[0]).toMatchObject({ type: "REQUEST_REJECTED", requestId: id, read: false });
			expect(inbox.body.items[0].message).toContain("Audit week");

			// Mark as read; someone else's notification is not reachable.
			const notificationId = inbox.body.items[0].id;
			expect(
				(await call("POST", `/notifications/${notificationId}/read`, { token: validator.token })).status,
			).toBe(404);
			expect((await call("POST", `/notifications/${notificationId}/read`, { token: alice.token })).status).toBe(
				200,
			);
			expect((await call("GET", "/notifications", { token: alice.token })).body.unreadCount).toBe(0);

			await call("POST", "/notifications/read-all", { token: validator.token });
			expect((await call("GET", "/notifications", { token: validator.token })).body.unreadCount).toBe(0);
		});

		it("leaves no history or notification behind when a submission is refused", async () => {
			// Events are published inside the transaction: a refused change produces no side effects.
			const mon = monday(2);
			await insertRequest(alice.user.id, mon, mon, RequestStatus.APPROVED);
			const res = await call("POST", "/requests", { token: alice.token, body: { startDate: mon, endDate: mon } });
			expect(res.status).toBe(409);
			expect((await call("GET", "/notifications", { token: validator.token })).body.unreadCount).toBe(0);
		});
	});
});
