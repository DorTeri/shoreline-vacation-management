import { beforeEach, describe, expect, it } from "vitest";
import { getDataSource } from "../../src/database/data-source";
import { VacationRequestEntity } from "../../src/database/entities";
import { RejectionCommentNotNull1766800000000 } from "../../src/database/migrations/1766800000000-RejectionCommentNotNull";
import { translateDatabaseError } from "../../src/database/pgErrors";
import { RequestStatus } from "../../src/domain/enums";
import { call } from "../support/api";
import {
	createRequester,
	createValidator,
	day,
	insertRequest,
	resetDatabase,
	today,
	TestUser,
} from "../support/fixtures";

const submit = (who: TestUser, startDate: string, endDate: string, reason?: string) =>
	call("POST", "/requests", { token: who.token, body: { startDate, endDate, reason } });

describe("Business rules (through the API)", () => {
	let alice: TestUser;
	let bob: TestUser;
	let validator: TestUser;

	beforeEach(async () => {
		await resetDatabase();
		alice = await createRequester();
		bob = await createRequester();
		validator = await createValidator();
	});

	describe("Rule 1: end date on or after start date", () => {
		it("accepts a one-day vacation", async () => {
			const res = await submit(alice, day(10), day(10));
			expect(res.status).toBe(201);
			expect(res.body).toMatchObject({ status: "PENDING", days: 1, startDate: day(10), endDate: day(10) });
		});

		it("refuses an end date before the start date", async () => {
			const res = await submit(alice, day(10), day(9));
			expect(res.status).toBe(422);
			expect(res.body.error.code).toBe("END_BEFORE_START");
		});

		it("is also guaranteed by the database", async () => {
			const ds = await getDataSource();
			await expect(insertRequest(alice.user.id, day(10), day(9))).rejects.toThrow(/chk_vacation_dates/);
			expect(await ds.getRepository(VacationRequestEntity).count()).toBe(0);
		});
	});

	describe("Rule 2: no overlapping requests for the same user", () => {
		it.each([RequestStatus.PENDING, RequestStatus.APPROVED])(
			"refuses an overlap with a %s request",
			async (status) => {
				await insertRequest(alice.user.id, day(10), day(14), status);
				const res = await submit(alice, day(14), day(16));
				expect(res.status).toBe(409);
				expect(res.body.error.code).toBe("OVERLAPPING_REQUEST");
			},
		);

		it.each([RequestStatus.REJECTED, RequestStatus.CANCELLED])("ignores %s requests", async (status) => {
			await insertRequest(alice.user.id, day(10), day(14), status);
			expect((await submit(alice, day(10), day(14))).status).toBe(201);
		});

		it("allows back-to-back requests and the same dates for another user", async () => {
			expect((await submit(alice, day(10), day(14))).status).toBe(201);
			expect((await submit(alice, day(15), day(16))).status).toBe(201);
			expect((await submit(bob, day(10), day(14))).status).toBe(201);
		});

		it("refuses an edit that creates an overlap, but lets a request overlap itself", async () => {
			await submit(alice, day(10), day(12));
			const second = await submit(alice, day(20), day(22));
			const into = await call("PUT", `/requests/${second.body.id}`, {
				token: alice.token,
				body: { startDate: day(12), endDate: day(21) },
			});
			expect(into.status).toBe(409);

			const self = await call("PUT", `/requests/${second.body.id}`, {
				token: alice.token,
				body: { startDate: day(21), endDate: day(23) },
			});
			expect(self.status).toBe(200);
		});

		it("holds under concurrency: of two simultaneous identical submissions, exactly one wins", async () => {
			const results = await Promise.all([submit(alice, day(10), day(12)), submit(alice, day(11), day(13))]);
			expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
		});

		it("is guaranteed by the database exclusion constraint", async () => {
			await insertRequest(alice.user.id, day(10), day(14), RequestStatus.APPROVED);
			await expect(insertRequest(alice.user.id, day(12), day(12))).rejects.toThrow(/excl_vacation_no_overlap/);
		});
	});

	describe("Rule 3: no requests in the past", () => {
		it("refuses a start date before today", async () => {
			const res = await submit(alice, day(-1), day(2));
			expect(res.status).toBe(422);
			expect(res.body.error).toMatchObject({ code: "START_IN_PAST", details: { today: today() } });
		});

		it("accepts a vacation starting today", async () => {
			expect((await submit(alice, today(), today())).status).toBe(201);
		});

		it("refuses moving a request into the past", async () => {
			const created = await submit(alice, day(5), day(6));
			const res = await call("PUT", `/requests/${created.body.id}`, {
				token: alice.token,
				body: { startDate: day(-2), endDate: day(6) },
			});
			expect(res.status).toBe(422);
			expect(res.body.error.code).toBe("START_IN_PAST");
		});
	});

	describe("Rule 4: only pending requests can be edited or cancelled by their owner", () => {
		it("edits and cancels a pending request", async () => {
			const created = await submit(alice, day(5), day(6), "Trip");
			const edited = await call("PUT", `/requests/${created.body.id}`, {
				token: alice.token,
				body: { startDate: day(7), endDate: day(9), reason: "Longer trip" },
			});
			expect(edited.status).toBe(200);
			expect(edited.body).toMatchObject({
				startDate: day(7),
				endDate: day(9),
				reason: "Longer trip",
				status: "PENDING",
			});

			const cancelled = await call("POST", `/requests/${created.body.id}/cancel`, { token: alice.token });
			expect(cancelled.status).toBe(200);
			expect(cancelled.body.status).toBe("CANCELLED");

			const again = await call("POST", `/requests/${created.body.id}/cancel`, { token: alice.token });
			expect(again.status).toBe(409);
			expect(again.body.error.code).toBe("NOT_PENDING");
		});

		it.each([RequestStatus.APPROVED, RequestStatus.REJECTED])(
			"refuses to edit or cancel a %s request",
			async (status) => {
				const request = await insertRequest(alice.user.id, day(5), day(6), status);
				const edit = await call("PUT", `/requests/${request.id}`, {
					token: alice.token,
					body: { startDate: day(8), endDate: day(9) },
				});
				const cancel = await call("POST", `/requests/${request.id}/cancel`, { token: alice.token });
				expect([edit.status, cancel.status]).toEqual([409, 409]);
				expect(edit.body.error.code).toBe("NOT_PENDING");
			},
		);

		describe("a pending request whose start date has passed", () => {
			let started: VacationRequestEntity;
			beforeEach(async () => {
				started = await insertRequest(alice.user.id, day(-2), day(3));
			});

			it("can no longer be edited, not even its reason", async () => {
				const res = await call("PUT", `/requests/${started.id}`, {
					token: alice.token,
					body: { startDate: started.startDate, endDate: started.endDate, reason: "New reason" },
				});
				expect(res.status).toBe(422);
				expect(res.body.error.code).toBe("START_IN_PAST");
				expect(res.body.error.message).toContain("already started");
			});

			it("can still be cancelled by its owner", async () => {
				const res = await call("POST", `/requests/${started.id}/cancel`, { token: alice.token });
				expect(res.status).toBe(200);
				expect(res.body.status).toBe("CANCELLED");
			});

			it("can still be approved or rejected by a validator", async () => {
				const res = await call("POST", `/requests/${started.id}/approve`, { token: validator.token });
				expect(res.status).toBe(200);
				expect(res.body.status).toBe("APPROVED");
			});
		});

		it("hides other people's requests (404, not 403)", async () => {
			const request = await insertRequest(bob.user.id, day(5), day(6));
			const edit = await call("PUT", `/requests/${request.id}`, {
				token: alice.token,
				body: { startDate: day(8), endDate: day(9) },
			});
			const cancel = await call("POST", `/requests/${request.id}/cancel`, { token: alice.token });
			const read = await call("GET", `/requests/${request.id}`, { token: alice.token });
			expect([edit.status, cancel.status, read.status]).toEqual([404, 404, 404]);
		});

		it("validates the id in the path", async () => {
			const res = await call("POST", "/requests/not-a-uuid/cancel", { token: alice.token });
			expect(res.status).toBe(400);
		});
	});

	describe("Rule 5: a rejection needs a comment", () => {
		it.each([{}, { comment: "" }, { comment: "    " }])("refuses %j", async (body) => {
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const res = await call("POST", `/requests/${request.id}/reject`, { token: validator.token, body });
			expect(res.status).toBe(422);
			expect(res.body.error.code).toBe("REJECTION_COMMENT_REQUIRED");
		});

		it("rejects with a comment, stores it, and frees the dates", async () => {
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const res = await call("POST", `/requests/${request.id}/reject`, {
				token: validator.token,
				body: { comment: "  Team offsite that week  " },
			});
			expect(res.status).toBe(200);
			expect(res.body).toMatchObject({
				status: "REJECTED",
				reviewComment: "Team offsite that week",
				reviewer: { id: validator.user.id },
			});
			expect((await submit(alice, day(5), day(6))).status).toBe(201);
		});

		it("is also guaranteed by the database, and the constraint maps to the same API error", async () => {
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const ds = await getDataSource();
			const failure = await ds
				.query(`UPDATE vacation_requests SET status = 'REJECTED', review_comment = '  ' WHERE id = $1`, [
					request.id,
				])
				.catch((error: unknown) => error);
			const translated = translateDatabaseError(failure);
			expect(translated).toMatchObject({ code: "REJECTION_COMMENT_REQUIRED", status: 422 });
		});

		it.each([
			["no comment (NULL)", null],
			["an empty comment", ""],
			["a whitespace-only comment", " \t "],
		])("the database refuses a rejection with %s, written directly", async (_, comment) => {
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const ds = await getDataSource();
			const failure = await ds
				.query(`UPDATE vacation_requests SET status = 'REJECTED', review_comment = $2 WHERE id = $1`, [
					request.id,
					comment,
				])
				.then(() => undefined)
				.catch((error: { driverError?: { constraint?: string } }) => error);
			expect(failure?.driverError?.constraint).toBe("chk_rejection_comment");
			const row = await ds.getRepository(VacationRequestEntity).findOneByOrFail({ id: request.id });
			expect(row.status).toBe(RequestStatus.PENDING);
		});

		it("the migration that tightened the constraint refuses to run over a rejected request without a comment", async () => {
			const migration = new RejectionCommentNotNull1766800000000();
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const ds = await getDataSource();
			const q = ds.createQueryRunner();
			try {
				await migration.down(q); // back to the old, NULL-tolerant constraint
				await q.query(`UPDATE vacation_requests SET status = 'REJECTED', review_comment = NULL WHERE id = $1`, [
					request.id,
				]);
				await expect(migration.up(q)).rejects.toThrow(request.id);
				const row = await ds.getRepository(VacationRequestEntity).findOneByOrFail({ id: request.id });
				expect(row).toMatchObject({ status: RequestStatus.REJECTED, reviewComment: null }); // history untouched
			} finally {
				await q.query(`DELETE FROM vacation_requests WHERE id = $1`, [request.id]);
				await migration.down(q);
				await migration.up(q);
				await q.release();
			}
		});

		it("the database accepts a rejection with a comment", async () => {
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const ds = await getDataSource();
			await ds.query(
				`UPDATE vacation_requests SET status = 'REJECTED', review_comment = 'Busy week' WHERE id = $1`,
				[request.id],
			);
			const row = await ds.getRepository(VacationRequestEntity).findOneByOrFail({ id: request.id });
			expect(row).toMatchObject({ status: RequestStatus.REJECTED, reviewComment: "Busy week" });
		});

		it("approval does not need a comment", async () => {
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const res = await call("POST", `/requests/${request.id}/approve`, { token: validator.token });
			expect(res.status).toBe(200);
			expect(res.body).toMatchObject({ status: "APPROVED", reviewComment: null });
		});
	});

	describe("Rule 6: only validators approve or reject", () => {
		it("forbids requesters, even on their own request", async () => {
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const approve = await call("POST", `/requests/${request.id}/approve`, { token: alice.token });
			const reject = await call("POST", `/requests/${request.id}/reject`, {
				token: alice.token,
				body: { comment: "x" },
			});
			expect([approve.status, reject.status]).toEqual([403, 403]);
		});

		it("reviews a request only once", async () => {
			const request = await insertRequest(alice.user.id, day(5), day(6));
			await call("POST", `/requests/${request.id}/approve`, { token: validator.token });
			const res = await call("POST", `/requests/${request.id}/reject`, {
				token: validator.token,
				body: { comment: "Changed my mind" },
			});
			expect(res.status).toBe(409);
			expect(res.body.error.code).toBe("NOT_PENDING");
		});

		it("lets exactly one of two concurrent reviews win", async () => {
			const other = await createValidator();
			const request = await insertRequest(alice.user.id, day(5), day(6));
			const results = await Promise.all([
				call("POST", `/requests/${request.id}/approve`, { token: validator.token }),
				call("POST", `/requests/${request.id}/reject`, { token: other.token, body: { comment: "No" } }),
			]);
			expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
		});

		it("returns 404 for an unknown request", async () => {
			const res = await call("POST", "/requests/00000000-0000-4000-8000-000000000000/approve", {
				token: validator.token,
			});
			expect(res.status).toBe(404);
		});
	});
});
