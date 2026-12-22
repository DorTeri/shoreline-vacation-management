import { EntityManager } from "typeorm";
import { RequestHistoryEntity } from "../database/entities";
import { IsoDate } from "../domain/dates";
import { HistoryAction, RequestStatus } from "../domain/enums";
import { EventBus, VacationEventType } from "./domainEvents";

interface EditableFields {
	startDate: IsoDate;
	endDate: IsoDate;
	reason: string | null;
}

/** "Dates changed from … to …; Reason changed": what an edit actually changed. */
function describeEdit(before: EditableFields, after: EditableFields): string {
	const changes: string[] = [];
	if (before.startDate !== after.startDate || before.endDate !== after.endDate) {
		changes.push(
			`Dates changed from ${before.startDate} → ${before.endDate} to ${after.startDate} → ${after.endDate}`,
		);
	}
	if (before.reason !== after.reason) changes.push("Reason changed");
	return changes.length > 0 ? changes.join("; ") : "Saved without changes";
}

/** Feature "request history": every state change becomes an immutable history row. */
export function registerAuditSubscriber(bus: EventBus): void {
	const record = (
		manager: EntityManager,
		row: Pick<RequestHistoryEntity, "requestId" | "actorId" | "action" | "fromStatus" | "toStatus" | "comment">,
	) => manager.getRepository(RequestHistoryEntity).insert(row);

	bus.subscribe(VacationEventType.SUBMITTED, async ({ request, actor }, m) => {
		await record(m, {
			requestId: request.id,
			actorId: actor.id,
			action: HistoryAction.SUBMITTED,
			fromStatus: null,
			toStatus: RequestStatus.PENDING,
			comment: request.reason,
		});
	});

	bus.subscribe(VacationEventType.UPDATED, async ({ request, actor, previous }, m) => {
		await record(m, {
			requestId: request.id,
			actorId: actor.id,
			action: HistoryAction.UPDATED,
			fromStatus: RequestStatus.PENDING,
			toStatus: RequestStatus.PENDING,
			comment: describeEdit(previous, request),
		});
	});

	bus.subscribe(VacationEventType.CANCELLED, async ({ request, actor }, m) => {
		await record(m, {
			requestId: request.id,
			actorId: actor.id,
			action: HistoryAction.CANCELLED,
			fromStatus: RequestStatus.PENDING,
			toStatus: RequestStatus.CANCELLED,
			comment: null,
		});
	});

	bus.subscribe(VacationEventType.APPROVED, async ({ request, actor, comment }, m) => {
		await record(m, {
			requestId: request.id,
			actorId: actor.id,
			action: HistoryAction.APPROVED,
			fromStatus: RequestStatus.PENDING,
			toStatus: RequestStatus.APPROVED,
			comment,
		});
	});

	bus.subscribe(VacationEventType.REJECTED, async ({ request, actor, comment }, m) => {
		await record(m, {
			requestId: request.id,
			actorId: actor.id,
			action: HistoryAction.REJECTED,
			fromStatus: RequestStatus.PENDING,
			toStatus: RequestStatus.REJECTED,
			comment,
		});
	});
}
