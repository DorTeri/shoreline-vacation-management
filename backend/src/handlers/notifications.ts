import { getContainer } from "../container";
import { NotificationListDto, toNotificationDto } from "../dto/notification.dto";
import { idParamSchema } from "../dto/vacationRequest.dto";
import { validate } from "../dto/validation";
import { readPathParams, requireAuth } from "../http/requestParsing";
import { InputParser, RouteHandler } from "../http/types";

// GET /notifications
export const listNotifications: RouteHandler = async (_input, event): Promise<NotificationListDto> => {
	const { notifications } = await getContainer();
	const { items, unreadCount } = await notifications.list(requireAuth(event));
	return { items: items.map(toNotificationDto), unreadCount };
};

// POST /notifications/:id/read
export const parseNotificationId: InputParser<{ id: string }> = (event) =>
	validate(idParamSchema, readPathParams(event));

export const markNotificationRead: RouteHandler<{ id: string }> = async ({ id }, event) => {
	const { notifications } = await getContainer();
	await notifications.markRead(requireAuth(event), id);
	return { ok: true };
};

// POST /notifications/read-all
export const markAllNotificationsRead: RouteHandler = async (_input, event) => {
	const { notifications } = await getContainer();
	await notifications.markAllRead(requireAuth(event));
	return { ok: true };
};
