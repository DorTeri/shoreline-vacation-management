import { EntityManager } from "typeorm";
import { AuthUser } from "../domain/authUser";
import { IsoDate } from "../domain/dates";
import { VacationRequestEntity } from "../database/entities";

/**
 * Facts that happened to a vacation request. Services publish them; subscribers (audit trail,
 * notifications) react. This keeps side effects out of the use cases without a command bus.
 */
export type VacationEvent =
	| { type: "vacation.submitted"; request: VacationRequestEntity; actor: AuthUser }
	| {
			type: "vacation.updated";
			request: VacationRequestEntity;
			actor: AuthUser;
			previous: { startDate: IsoDate; endDate: IsoDate };
	  }
	| { type: "vacation.cancelled"; request: VacationRequestEntity; actor: AuthUser }
	| { type: "vacation.approved"; request: VacationRequestEntity; actor: AuthUser; comment: string | null }
	| { type: "vacation.rejected"; request: VacationRequestEntity; actor: AuthUser; comment: string };

export type VacationEventType = VacationEvent["type"];
type EventOf<T extends VacationEventType> = Extract<VacationEvent, { type: T }>;

/** Subscribers receive the transaction's EntityManager, so their writes commit or roll back with the change. */
export type EventSubscriber<T extends VacationEventType> = (event: EventOf<T>, manager: EntityManager) => Promise<void>;

export class EventBus {
	private readonly subscribers = new Map<VacationEventType, EventSubscriber<VacationEventType>[]>();

	subscribe<T extends VacationEventType>(type: T, subscriber: EventSubscriber<T>): void {
		const list = this.subscribers.get(type) ?? [];
		list.push(subscriber as unknown as EventSubscriber<VacationEventType>);
		this.subscribers.set(type, list);
	}

	/** Runs subscribers in registration order, inside the caller's transaction. */
	async publish(event: VacationEvent, manager: EntityManager): Promise<void> {
		for (const subscriber of this.subscribers.get(event.type) ?? []) {
			await subscriber(event as never, manager);
		}
	}
}
