import { NotificationEntity } from "../database/entities";
import { NotificationType } from "../domain/enums";

export interface NotificationDto {
	id: string;
	type: NotificationType;
	message: string;
	requestId: string | null;
	read: boolean;
	createdAt: string;
}

export interface NotificationListDto {
	items: NotificationDto[];
	unreadCount: number;
}

export const toNotificationDto = (n: NotificationEntity): NotificationDto => ({
	id: n.id,
	type: n.type,
	message: n.message,
	requestId: n.requestId,
	read: n.readAt !== null,
	createdAt: n.createdAt.toISOString(),
});
