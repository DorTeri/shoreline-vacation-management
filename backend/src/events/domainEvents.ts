import { EntityManager } from "typeorm";
import { VacationRequestEntity } from "../database/entities";
import { AuthUser } from "../domain/authUser";
import { IsoDate } from "../domain/dates";

export const VacationEventType = {
	SUBMITTED: "vacation.submitted",
	UPDATED: "vacation.updated",
	CANCELLED: "vacation.cancelled",
	APPROVED: "vacation.approved",
	REJECTED: "vacation.rejected",
} as const;
export type VacationEventType = (typeof VacationEventType)[keyof typeof VacationEventType];

interface EventBase {
	request: VacationRequestEntity;
	actor: AuthUser;
}

/**
 * Facts that happened to a vacation request. Services publish them; subscribers (audit trail,
 * notifications) react. This keeps side effects out of the use cases without a command bus.
 */
export type VacationEvent =
	| (EventBase & { type: typeof VacationEventType.SUBMITTED })
	| (EventBase & {
			type: typeof VacationEventType.UPDATED;
			previous: { startDate: IsoDate; endDate: IsoDate; reason: string | null };
	  })
	| (EventBase & { type: typeof VacationEventType.CANCELLED })
	| (EventBase & { type: typeof VacationEventType.APPROVED; comment: string | null })
	| (EventBase & { type: typeof VacationEventType.REJECTED; comment: string });

type EventOf<T extends VacationEventType> = Extract<VacationEvent, { type: T }>;

/** Subscribers receive the transaction's EntityManager, so their writes commit or roll back with the change. */
export type EventSubscriber<T extends VacationEventType> = (event: EventOf<T>, manager: EntityManager) => Promise<void>;

type SubscriberLists = { [T in VacationEventType]: EventSubscriber<T>[] };

export class EventBus {
	private readonly subscribers: SubscriberLists = {
		[VacationEventType.SUBMITTED]: [],
		[VacationEventType.UPDATED]: [],
		[VacationEventType.CANCELLED]: [],
		[VacationEventType.APPROVED]: [],
		[VacationEventType.REJECTED]: [],
	};

	subscribe<T extends VacationEventType>(type: T, subscriber: EventSubscriber<T>): void {
		const list: EventSubscriber<T>[] = this.subscribers[type];
		list.push(subscriber);
	}

	/** Runs subscribers in registration order, inside the caller's transaction. */
	async publish<T extends VacationEventType>(event: EventOf<T> & { type: T }, manager: EntityManager): Promise<void> {
		const list: EventSubscriber<T>[] = this.subscribers[event.type];
		for (const subscriber of list) {
			await subscriber(event, manager);
		}
	}
}
