import { EntityManager } from "typeorm";
import { NotificationEntity, UserEntity } from "../database/entities";
import { IsoDate } from "../domain/dates";
import { NotificationType, Role } from "../domain/enums";
import { EventBus, VacationEventType } from "./domainEvents";
import { MAX_TEXT_LENGTH } from "../domain/limits";
import { HolidayService } from "../services/HolidayService";

/** Feature "in-app notifications": validators hear about new work, requesters about decisions. */
export function registerNotificationSubscriber(bus: EventBus, holidays: HolidayService): void {
	const span = (start: IsoDate, end: IsoDate) => (start === end ? start : `${start} → ${end}`);
	const truncate = (message: string) => message.slice(0, MAX_TEXT_LENGTH.notificationMessage);

	const notifyValidators = async (m: EntityManager, type: NotificationType, message: string, requestId: string) => {
		const validators = await m
			.getRepository(UserEntity)
			.find({ where: { role: Role.VALIDATOR }, select: { id: true } });
		if (validators.length === 0) return;
		await m
			.getRepository(NotificationEntity)
			.insert(validators.map((v) => ({ userId: v.id, type, message: truncate(message), requestId })));
	};

	const notifyUser = (m: EntityManager, userId: string, type: NotificationType, message: string, requestId: string) =>
		m.getRepository(NotificationEntity).insert({ userId, type, message: truncate(message), requestId });

	bus.subscribe(VacationEventType.SUBMITTED, async ({ request, actor }, m) => {
		// A request is only saved once its days are known, so the holidays are there.
		const calendar = await holidays.calendar(request.startDate, request.endDate, m);
		const days = calendar.workingDays(request.startDate, request.endDate);
		await notifyValidators(
			m,
			NotificationType.REQUEST_SUBMITTED,
			`${actor.fullName} requested ${days} working day(s) off: ${span(request.startDate, request.endDate)}.`,
			request.id,
		);
	});

	bus.subscribe(VacationEventType.UPDATED, async ({ request, actor }, m) => {
		await notifyValidators(
			m,
			NotificationType.REQUEST_UPDATED,
			`${actor.fullName} changed a pending request to ${span(request.startDate, request.endDate)}.`,
			request.id,
		);
	});

	bus.subscribe(VacationEventType.CANCELLED, async ({ request, actor }, m) => {
		await notifyValidators(
			m,
			NotificationType.REQUEST_CANCELLED,
			`${actor.fullName} cancelled the request for ${span(request.startDate, request.endDate)}.`,
			request.id,
		);
	});

	bus.subscribe(VacationEventType.APPROVED, async ({ request, actor }, m) => {
		await notifyUser(
			m,
			request.userId,
			NotificationType.REQUEST_APPROVED,
			`${actor.fullName} approved your vacation ${span(request.startDate, request.endDate)}.`,
			request.id,
		);
	});

	bus.subscribe(VacationEventType.REJECTED, async ({ request, actor, comment }, m) => {
		await notifyUser(
			m,
			request.userId,
			NotificationType.REQUEST_REJECTED,
			`${actor.fullName} rejected your vacation ${span(request.startDate, request.endDate)}: "${comment}"`,
			request.id,
		);
	});
}
