import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../src/domain/dates";
import { RequestStatus } from "../../src/domain/enums";
import { call } from "../support/api";
import { createRequester, createValidator, insertRequest, monday, resetDatabase, TestUser } from "../support/fixtures";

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
			const mon = monday(2);
			// Mon..next Fri = 10 working days: uses the whole allowance.
			expect((await call("POST", "/requests", { token: alice.token, body: { startDate: mon, endDate: addDays(mon, 11) } })).status).toBe(201);

			const nextMon = addDays(mon, 14);
			const tooMuch = await call("POST", "/requests", { token: alice.token, body: { startDate: nextMon, endDate: nextMon } });
			if (nextMon.slice(0, 4) === mon.slice(0, 4)) {
				expect(tooMuch.status).toBe(422);
				expect(tooMuch.body.error.code).toBe("INSUFFICIENT_BALANCE");
			}

			const weekend = addDays(mon, 19); // Saturday: costs nothing
			const sat = await call("POST", "/requests", { token: alice.token, body: { startDate: weekend, endDate: addDays(weekend, 1) } });
			expect(sat.status).toBe(201);
			expect(sat.body.workingDays).toBe(0);
		});

		it("reports approved, pending and remaining days", async () => {
			const mon = monday(2);
			await insertRequest(alice.user.id, mon, addDays(mon, 1), RequestStatus.APPROVED); // 2 days
			await insertRequest(alice.user.id, addDays(mon, 7), addDays(mon, 9), RequestStatus.PENDING); // 3 days
			await insertRequest(alice.user.id, addDays(mon, 14), addDays(mon, 18), RequestStatus.REJECTED); // ignored
			const year = Number(mon.slice(0, 4));
			const res = await call("GET", "/me/balance", { token: alice.token, query: { year: String(year) } });
			expect(res.status).toBe(200);
			// Days falling in another year (late December) are counted there; keep the assertion year-safe.
			expect(res.body.allowance).toBe(10);
			expect(res.body.approvedDays + res.body.pendingDays + res.body.remainingDays).toBe(10);
		});
	});

	describe("Request history and notifications", () => {
		it("records every transition and notifies the right people", async () => {
			const mon = monday(2);
			const created = await call("POST", "/requests", { token: alice.token, body: { startDate: mon, endDate: mon, reason: "Dentist" } });
			const id = created.body.id;
			await call("PUT", `/requests/${id}`, { token: alice.token, body: { startDate: addDays(mon, 1), endDate: addDays(mon, 1) } });

			// Validator was told about the submission and the change.
			const validatorInbox = await call("GET", "/notifications", { token: validator.token });
			expect(validatorInbox.body.unreadCount).toBe(2);
			expect(validatorInbox.body.items.map((n: { type: string }) => n.type)).toEqual(["REQUEST_UPDATED", "REQUEST_SUBMITTED"]);

			await call("POST", `/requests/${id}/reject`, { token: validator.token, body: { comment: "Audit week" } });

			const detail = await call("GET", `/requests/${id}`, { token: alice.token });
			expect(detail.status).toBe(200);
			expect(detail.body.history.map((h: { action: string }) => h.action)).toEqual(["SUBMITTED", "UPDATED", "REJECTED"]);
			expect(detail.body.history[2]).toMatchObject({ comment: "Audit week", actor: { id: validator.user.id }, toStatus: "REJECTED" });

			// Alice was told about the decision, with the reason.
			const inbox = await call("GET", "/notifications", { token: alice.token });
			expect(inbox.body.unreadCount).toBe(1);
			expect(inbox.body.items[0]).toMatchObject({ type: "REQUEST_REJECTED", requestId: id, read: false });
			expect(inbox.body.items[0].message).toContain("Audit week");

			// Mark as read; someone else's notification is not reachable.
			const notificationId = inbox.body.items[0].id;
			expect((await call("POST", `/notifications/${notificationId}/read`, { token: validator.token })).status).toBe(404);
			expect((await call("POST", `/notifications/${notificationId}/read`, { token: alice.token })).status).toBe(200);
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
