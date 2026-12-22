import { DataSource, IsNull } from "typeorm";
import { NotificationEntity } from "../database/entities";
import { AuthUser } from "../domain/authUser";
import { NotFoundError } from "../domain/errors";

export class NotificationService {
	constructor(private readonly ds: DataSource) {}

	async list(actor: AuthUser, limit = 20): Promise<{ items: NotificationEntity[]; unreadCount: number }> {
		const repo = this.ds.getRepository(NotificationEntity);
		const [items, unreadCount] = await Promise.all([
			repo.find({ where: { userId: actor.id }, order: { createdAt: "DESC" }, take: limit }),
			repo.countBy({ userId: actor.id, readAt: IsNull() }),
		]);
		return { items, unreadCount };
	}

	async markRead(actor: AuthUser, id: string): Promise<void> {
		const repo = this.ds.getRepository(NotificationEntity);
		const notification = await repo.findOneBy({ id, userId: actor.id });
		if (!notification) throw new NotFoundError("Notification");
		if (!notification.readAt) await repo.update({ id }, { readAt: new Date() });
	}

	async markAllRead(actor: AuthUser): Promise<void> {
		await this.ds
			.getRepository(NotificationEntity)
			.update({ userId: actor.id, readAt: IsNull() }, { readAt: new Date() });
	}
}
