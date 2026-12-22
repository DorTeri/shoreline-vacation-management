import { beforeEach, describe, expect, it } from "vitest";
import { getContainer } from "../../src/container";
import { getDataSource } from "../../src/database/data-source";
import { RequestHistoryEntity } from "../../src/database/entities";
import { addDays } from "../../src/domain/dates";
import { RequestStatus } from "../../src/domain/enums";
import { AuthenticationError } from "../../src/domain/errors";
import { call } from "../support/api";
import { createRequester, createValidator, insertRequest, monday, resetDatabase, TestUser } from "../support/fixtures";

const NEW_PASSWORD = "Welcome2027!";

/** Creates an employee through the API, as a validator would, and signs them in. */
async function hireAndSignIn(validator: TestUser, body: Record<string, unknown> = {}) {
	const created = await call("POST", "/employees", {
		token: validator.token,
		body: { fullName: "Erin Walsh", email: "erin@test.io", password: NEW_PASSWORD, ...body },
	});
	expect(created.status).toBe(201);
	const login = await call("POST", "/auth/login", {
		body: { email: created.body.email, password: NEW_PASSWORD },
	});
	expect(login.status).toBe(200);
	return { employee: created.body, token: login.body.token as string };
}

const setAllowance = (validator: TestUser, employee: { id: string; fullName: string; email: string }, n: number) =>
	call("PUT", `/employees/${employee.id}`, {
		token: validator.token,
		body: { fullName: employee.fullName, email: employee.email, annualAllowance: n },
	});

describe("Feature: employee management", () => {
	let validator: TestUser;

	beforeEach(async () => {
		await resetDatabase();
		validator = await createValidator();
	});

	describe("access", () => {
		it("lets validators list requesters only, without password hashes", async () => {
			const alice = await createRequester({ fullName: "Alice A" });
			const res = await call("GET", "/employees", { token: validator.token });
			expect(res.status).toBe(200);
			expect(res.body).toHaveLength(1);
			expect(res.body[0]).toEqual({
				id: alice.user.id,
				email: alice.user.email,
				fullName: "Alice A",
				annualAllowance: 25,
				isActive: true,
				createdAt: expect.any(String),
			});
			expect(res.raw).not.toMatch(/password/i);
		});

		it("refuses requesters on every employee route (403) and anonymous callers (401)", async () => {
			const alice = await createRequester();
			const id = alice.user.id;
			const attempts = [
				call("GET", "/employees", { token: alice.token }),
				call("POST", "/employees", {
					token: alice.token,
					body: { fullName: "X", email: "x@test.io", password: NEW_PASSWORD },
				}),
				call("PUT", `/employees/${id}`, {
					token: alice.token,
					body: { fullName: "X", email: alice.user.email, annualAllowance: 99 },
				}),
				call("POST", `/employees/${id}/deactivate`, { token: alice.token }),
				call("POST", `/employees/${id}/reactivate`, { token: alice.token }),
			];
			for (const res of await Promise.all(attempts)) expect(res.status).toBe(403);
			expect((await call("GET", "/employees")).status).toBe(401);
		});

		it("checks the role in the service too, whoever calls it", async () => {
			const alice = await createRequester();
			const { employees } = await getContainer();
			const actor = {
				id: alice.user.id,
				email: alice.user.email,
				fullName: alice.user.fullName,
				role: alice.user.role,
			};
			await expect(employees.list(actor)).rejects.toMatchObject({ code: "FORBIDDEN" });
		});

		it("never changes a validator account", async () => {
			const other = await createValidator();
			const id = other.user.id;
			const edit = await call("PUT", `/employees/${id}`, {
				token: validator.token,
				body: { fullName: "Changed", email: other.user.email, annualAllowance: 1 },
			});
			const deactivate = await call("POST", `/employees/${id}/deactivate`, { token: validator.token });
			const reactivate = await call("POST", `/employees/${id}/reactivate`, { token: validator.token });
			for (const res of [edit, deactivate, reactivate]) {
				expect(res.status).toBe(403);
				expect(res.body.error.code).toBe("FORBIDDEN");
			}
			expect((await call("GET", "/auth/me", { token: other.token })).body.fullName).toBe(other.user.fullName);
		});

		it("answers 404 for an unknown employee and 400 for a malformed id", async () => {
			const unknown = await call("POST", "/employees/00000000-0000-4000-8000-000000000000/deactivate", {
				token: validator.token,
			});
			expect(unknown.status).toBe(404);
			expect((await call("POST", "/employees/nope/deactivate", { token: validator.token })).status).toBe(400);
		});
	});

	describe("create", () => {
		it("creates a requester with a custom allowance and a normalised email, who can sign in", async () => {
			const { employee, token } = await hireAndSignIn(validator, {
				email: "  Erin.Walsh@Test.IO ",
				annualAllowance: 18,
			});
			expect(employee).toMatchObject({ email: "erin.walsh@test.io", annualAllowance: 18, isActive: true });

			const me = await call("GET", "/auth/me", { token });
			expect(me.body).toMatchObject({ role: "REQUESTER", annualAllowance: 18 });
			const balance = await call("GET", "/me/balance", { token, query: { year: "2027" } });
			expect(balance.body).toMatchObject({ allowance: 18, approvedDays: 0, pendingDays: 0, remainingDays: 18 });
		});

		it("uses 25 days when no allowance is given, and never accepts a role", async () => {
			const { employee } = await hireAndSignIn(validator);
			expect(employee.annualAllowance).toBe(25);

			const withRole = await call("POST", "/employees", {
				token: validator.token,
				body: { fullName: "Mallory", email: "mallory@test.io", password: NEW_PASSWORD, role: "VALIDATOR" },
			});
			expect(withRole.status).toBe(400);
		});

		it("refuses an email already used, whatever its case", async () => {
			await createRequester({ email: "taken@test.io" });
			const res = await call("POST", "/employees", {
				token: validator.token,
				body: { fullName: "Twin", email: "TAKEN@test.io", password: NEW_PASSWORD },
			});
			expect(res.status).toBe(409);
			expect(res.body.error.code).toBe("EMAIL_TAKEN");
		});

		it("validates the allowance, the password and the other fields", async () => {
			const fieldsOf = async (body: Record<string, unknown>) => {
				const res = await call("POST", "/employees", {
					token: validator.token,
					body: { fullName: "Erin", email: "erin@test.io", password: NEW_PASSWORD, ...body },
				});
				expect(res.status).toBe(400);
				return res.body.error.details.fields.map((f: { field: string }) => f.field);
			};
			for (const annualAllowance of [-1, 2.5, "10", 366, null]) {
				expect(await fieldsOf({ annualAllowance })).toEqual(["annualAllowance"]);
			}
			expect(await fieldsOf({ password: "short" })).toEqual(["password"]);
			expect(await fieldsOf({ password: "x".repeat(73) })).toEqual(["password"]);
			expect(await fieldsOf({ fullName: "   " })).toEqual(["fullName"]);
			expect(await fieldsOf({ email: "not-an-email" })).toEqual(["email"]);
		});
	});

	describe("edit and allowance", () => {
		it("updates name, email and allowance; the balance follows at once", async () => {
			const { employee, token } = await hireAndSignIn(validator);
			const res = await call("PUT", `/employees/${employee.id}`, {
				token: validator.token,
				body: { fullName: "Erin Walsh-Park", email: "Erin.Park@Test.io", annualAllowance: 30 },
			});
			expect(res.status).toBe(200);
			expect(res.body).toMatchObject({
				fullName: "Erin Walsh-Park",
				email: "erin.park@test.io",
				annualAllowance: 30,
			});

			expect((await call("GET", "/me/balance", { token })).body.allowance).toBe(30);
			const login = await call("POST", "/auth/login", {
				body: { email: "erin.park@test.io", password: NEW_PASSWORD },
			});
			expect(login.status).toBe(200);
		});

		it("refuses to take another account's email", async () => {
			const { employee } = await hireAndSignIn(validator);
			await createRequester({ email: "bob@test.io" });
			const res = await call("PUT", `/employees/${employee.id}`, {
				token: validator.token,
				body: { fullName: employee.fullName, email: "BOB@test.io", annualAllowance: 25 },
			});
			expect(res.status).toBe(409);
			expect(res.body.error.code).toBe("EMAIL_TAKEN");
		});

		it("refuses an allowance below the days reserved this year, and accepts exactly that many", async () => {
			const { employee } = await hireAndSignIn(validator);
			// monday(2) is Easter Monday 2027-03-29, a public holiday: this test is about something else.
			const mon = monday(3);
			await insertRequest(employee.id, mon, addDays(mon, 4), RequestStatus.APPROVED); // 5 working days
			await insertRequest(employee.id, addDays(mon, 7), addDays(mon, 9), RequestStatus.PENDING); // 3
			await insertRequest(employee.id, addDays(mon, 14), addDays(mon, 18), RequestStatus.REJECTED); // ignored
			await insertRequest(employee.id, addDays(mon, 21), addDays(mon, 25), RequestStatus.CANCELLED); // ignored

			const tooLow = await setAllowance(validator, employee, 7);
			expect(tooLow.status).toBe(422);
			expect(tooLow.body.error).toMatchObject({
				code: "ALLOWANCE_BELOW_RESERVED",
				details: { year: 2027, reservedDays: 8, allowance: 7 },
			});
			expect((await setAllowance(validator, employee, 8)).status).toBe(200);
		});

		it("checks later years too, but not past years", async () => {
			const { employee } = await hireAndSignIn(validator);
			await insertRequest(employee.id, "2026-06-01", "2026-06-12", RequestStatus.APPROVED); // 10 days, last year
			await insertRequest(employee.id, "2028-02-07", "2028-02-11", RequestStatus.APPROVED); // 5 days, next year

			const belowNextYear = await setAllowance(validator, employee, 4);
			expect(belowNextYear.status).toBe(422);
			expect(belowNextYear.body.error.details).toMatchObject({ year: 2028, reservedDays: 5 });
			// 2026 used 10 days, but a past year does not block the change.
			expect((await setAllowance(validator, employee, 5)).status).toBe(200);
		});

		it("is the allowance the balance rule uses for new requests", async () => {
			const { employee, token } = await hireAndSignIn(validator);
			// monday(2) is Easter Monday 2027-03-29, a public holiday: this test is about something else.
			const mon = monday(3);
			const first = await call("POST", "/requests", {
				token,
				body: { startDate: mon, endDate: addDays(mon, 4) },
			});
			expect(first.status).toBe(201);

			expect((await setAllowance(validator, employee, 5)).status).toBe(200);
			const next = addDays(mon, 7);
			const refused = await call("POST", "/requests", { token, body: { startDate: next, endDate: next } });
			expect(refused.status).toBe(422);
			expect(refused.body.error).toMatchObject({
				code: "INSUFFICIENT_BALANCE",
				details: { year: 2027, remaining: 0, allowance: 5 },
			});

			expect((await setAllowance(validator, employee, 6)).status).toBe(200);
			expect((await call("POST", "/requests", { token, body: { startDate: next, endDate: next } })).status).toBe(
				201,
			);
		});

		it("never ends with more days reserved than allowed when a request and a reduction race", async () => {
			const { employee, token } = await hireAndSignIn(validator, { annualAllowance: 10 });
			const mon = monday(2);
			// 5 days already reserved. Concurrently: 5 more days, and a cut to 5. Only one of them can win.
			await insertRequest(employee.id, mon, addDays(mon, 4), RequestStatus.APPROVED);
			const week = addDays(mon, 7);
			const [request, cut] = await Promise.all([
				call("POST", "/requests", { token, body: { startDate: week, endDate: addDays(week, 4) } }),
				setAllowance(validator, employee, 5),
			]);
			const statuses = [request.status, cut.status];
			expect(statuses.filter((s) => s < 300)).toHaveLength(1);
			expect(statuses.filter((s) => s === 422)).toHaveLength(1);

			const balance = await call("GET", "/me/balance", { token });
			expect(balance.body.approvedDays + balance.body.pendingDays).toBeLessThanOrEqual(balance.body.allowance);
		});
	});

	describe("deactivation", () => {
		it("refuses while requests are pending, and works once they are resolved", async () => {
			const { employee, token } = await hireAndSignIn(validator);
			const mon = monday(2);
			const pending = await call("POST", "/requests", { token, body: { startDate: mon, endDate: mon } });

			const refused = await call("POST", `/employees/${employee.id}/deactivate`, { token: validator.token });
			expect(refused.status).toBe(409);
			expect(refused.body.error).toMatchObject({ code: "PENDING_REQUESTS_EXIST", details: { pendingCount: 1 } });
			expect((await call("GET", "/auth/me", { token })).status).toBe(200); // still active, nothing cancelled

			await call("POST", `/requests/${pending.body.id}/approve`, { token: validator.token, body: {} });
			const done = await call("POST", `/employees/${employee.id}/deactivate`, { token: validator.token });
			expect(done.status).toBe(200);
			expect(done.body.isActive).toBe(false);
		});

		it("blocks sign-in and existing tokens; reactivation restores access", async () => {
			const { employee, token } = await hireAndSignIn(validator);
			await call("POST", `/employees/${employee.id}/deactivate`, { token: validator.token });

			const login = await call("POST", "/auth/login", {
				body: { email: employee.email, password: NEW_PASSWORD },
			});
			expect(login.status).toBe(401);
			expect(login.body.error.code).toBe("ACCOUNT_INACTIVE");
			// A wrong password still gets the generic answer: the account's state is not revealed.
			const wrong = await call("POST", "/auth/login", { body: { email: employee.email, password: "nope" } });
			expect(wrong.body.error.code).toBe("INVALID_CREDENTIALS");

			const withOldToken = await call("GET", "/requests/mine", { token });
			expect(withOldToken.status).toBe(401);
			expect(withOldToken.body.error.code).toBe("UNAUTHENTICATED");

			const list = await call("GET", "/employees", { token: validator.token });
			expect(list.body.find((e: { id: string }) => e.id === employee.id).isActive).toBe(false);

			const back = await call("POST", `/employees/${employee.id}/reactivate`, { token: validator.token });
			expect(back.status).toBe(200);
			expect(back.body.isActive).toBe(true);
			expect(
				(await call("POST", "/auth/login", { body: { email: employee.email, password: NEW_PASSWORD } })).status,
			).toBe(200);
		});

		it("keeps requests, history, approved vacations and calendar entries", async () => {
			const { employee, token } = await hireAndSignIn(validator);
			const mon = monday(2);
			const approved = await call("POST", "/requests", {
				token,
				body: { startDate: mon, endDate: addDays(mon, 1) },
			});
			await call("POST", `/requests/${approved.body.id}/approve`, { token: validator.token, body: {} });
			const rejected = await call("POST", "/requests", {
				token,
				body: { startDate: addDays(mon, 7), endDate: addDays(mon, 7) },
			});
			await call("POST", `/requests/${rejected.body.id}/reject`, {
				token: validator.token,
				body: { comment: "No" },
			});

			const ds = await getDataSource();
			const historyBefore = await ds.getRepository(RequestHistoryEntity).count();
			expect(
				(await call("POST", `/employees/${employee.id}/deactivate`, { token: validator.token })).status,
			).toBe(200);

			expect(await ds.getRepository(RequestHistoryEntity).count()).toBe(historyBefore);
			const theirs = await call("GET", "/requests", { token: validator.token, query: { userId: employee.id } });
			expect(theirs.body.items.map((r: { status: string }) => r.status).sort()).toEqual(["APPROVED", "REJECTED"]);
			const detail = await call("GET", `/requests/${approved.body.id}`, { token: validator.token });
			expect(detail.body.history.map((h: { action: string }) => h.action)).toEqual(["SUBMITTED", "APPROVED"]);
			const calendar = await call("GET", "/calendar", {
				token: validator.token,
				query: { from: mon, to: addDays(mon, 6) },
			});
			expect(calendar.body.entries.map((e: { id: string }) => e.id)).toEqual([approved.body.id]);

			await call("POST", `/employees/${employee.id}/reactivate`, { token: validator.token });
			const login = await call("POST", "/auth/login", {
				body: { email: employee.email, password: NEW_PASSWORD },
			});
			const mine = await call("GET", "/requests/mine", { token: login.body.token });
			expect(mine.body).toHaveLength(2);
		});

		it("refuses a request write from an account deactivated after it signed in (checked under the lock)", async () => {
			const { employee } = await hireAndSignIn(validator);
			await call("POST", `/employees/${employee.id}/deactivate`, { token: validator.token });
			const { requests } = await getContainer();
			const signedInBefore = {
				id: employee.id,
				email: employee.email,
				fullName: employee.fullName,
				role: "REQUESTER" as const,
			};
			const mon = monday(2);
			await expect(
				requests.create(signedInBefore, { startDate: mon, endDate: mon, reason: null }),
			).rejects.toBeInstanceOf(AuthenticationError);
		});
	});
});
