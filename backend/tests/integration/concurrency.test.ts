import { beforeEach, describe, expect, it } from "vitest";
import { getDataSource } from "../../src/database/data-source";
import { NotificationEntity, RequestHistoryEntity, VacationRequestEntity } from "../../src/database/entities";
import { HistoryAction, RequestStatus } from "../../src/domain/enums";
import { call } from "../support/api";
import { createRequester, createValidator, day, insertRequest, resetDatabase, TestUser } from "../support/fixtures";

const ROUNDS = 15;

type Decision = "approve" | "reject";
type OwnerAction = "cancel" | "edit";

/**
 * A validator decides while the owner cancels or edits the same pending request, at the same moment.
 * Every round must end like one of the two serial orders, with no 500, and with exactly the history rows
 * and notifications of the operations that succeeded. (Regression: these used to deadlock and answer 500.)
 */
describe("Concurrent review and owner changes", () => {
	let owner: TestUser;
	let validator: TestUser;

	beforeEach(async () => {
		await resetDatabase();
		owner = await createRequester();
		validator = await createValidator();
		await createValidator(); // two validators: an edit or a cancel notifies both
	});

	const decide = (decision: Decision, id: string) =>
		call("POST", `/requests/${id}/${decision}`, {
			token: validator.token,
			body: decision === "reject" ? { comment: "Team is short that week" } : {},
		});
	const ownerDoes = (action: OwnerAction, id: string, date: string) =>
		action === "cancel"
			? call("POST", `/requests/${id}/cancel`, { token: owner.token })
			: call("PUT", `/requests/${id}`, {
					token: owner.token,
					body: { startDate: date, endDate: date, reason: "Moved" },
				});

	const pairs: Array<[Decision, OwnerAction]> = [
		["approve", "cancel"],
		["approve", "edit"],
		["reject", "cancel"],
		["reject", "edit"],
	];

	it.each(pairs)(
		"%s vs %s: always a valid serial outcome, never a 500",
		async (decision, action) => {
			const ds = await getDataSource();
			const decided = decision === "approve" ? RequestStatus.APPROVED : RequestStatus.REJECTED;
			const outcomes = new Set<string>();

			for (let round = 0; round < ROUNDS; round++) {
				const date = day(7 + round * 2);
				const request = await insertRequest(owner.user.id, date, date);
				const [own, review] = await Promise.all([
					ownerDoes(action, request.id, date),
					decide(decision, request.id),
				]);
				outcomes.add(`${action} ${own.status} / ${decision} ${review.status}`);

				const final = await ds.getRepository(VacationRequestEntity).findOneByOrFail({ id: request.id });
				const history = await ds.getRepository(RequestHistoryEntity).find({ where: { requestId: request.id } });
				const notifications = await ds
					.getRepository(NotificationEntity)
					.count({ where: { requestId: request.id } });

				if (action === "cancel") {
					// Serial orders: cancel then decide (409 NOT_PENDING), or decide then cancel (409 NOT_PENDING).
					expect([own.status, review.status].sort()).toEqual([200, 409]);
					expect(final.status).toBe(own.status === 200 ? RequestStatus.CANCELLED : decided);
					expect(history.map((h) => h.action)).toEqual([
						own.status === 200
							? HistoryAction.CANCELLED
							: decision === "approve"
								? HistoryAction.APPROVED
								: HistoryAction.REJECTED,
					]);
					expect(notifications).toBe(own.status === 200 ? 2 : 1); // cancel: both validators; decision: the owner
				} else {
					// Serial orders: edit then decide (both 200: the edited request is decided), or decide then edit (409).
					expect(review.status).toBe(200);
					expect([200, 409]).toContain(own.status);
					expect(final.status).toBe(decided);
					const decisionAction = decision === "approve" ? HistoryAction.APPROVED : HistoryAction.REJECTED;
					expect(history.map((h) => h.action).sort()).toEqual(
						own.status === 200 ? [decisionAction, HistoryAction.UPDATED].sort() : [decisionAction],
					);
					expect(notifications).toBe(own.status === 200 ? 3 : 1);
				}
				if (own.status === 409) expect(own.body.error.code).toBe("NOT_PENDING");
				if (review.status === 409) expect(review.body.error.code).toBe("NOT_PENDING");
			}
			expect([...outcomes].every((o) => !o.includes("500"))).toBe(true);
		},
		60_000,
	);
});
