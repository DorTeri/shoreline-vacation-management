import { EntityManager } from "typeorm";
import { RequestHistoryEntity } from "../database/entities";
import { HistoryAction, RequestStatus } from "../domain/enums";
import { EventBus, VacationEventType } from "./domainEvents";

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
			comment: `Dates changed from ${previous.startDate} → ${previous.endDate} to ${request.startDate} → ${request.endDate}`,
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
