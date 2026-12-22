import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { NotificationType } from "../../domain/enums";
import { UserEntity } from "./User.entity";
import { VacationRequestEntity } from "./VacationRequest.entity";
import { MAX_TEXT_LENGTH } from "../../domain/limits";

@Entity({ name: "notifications" })
export class NotificationEntity {
	@PrimaryGeneratedColumn("uuid")
	id!: string;

	@Column({ name: "user_id", type: "uuid" })
	userId!: string;

	@ManyToOne(() => UserEntity, { onDelete: "CASCADE" })
	@JoinColumn({ name: "user_id" })
	user?: UserEntity;

	@Column({ type: "varchar", length: 40 })
	type!: NotificationType;

	@Column({ type: "varchar", length: MAX_TEXT_LENGTH.notificationMessage })
	message!: string;

	@Column({ name: "request_id", type: "uuid", nullable: true })
	requestId!: string | null;

	@ManyToOne(() => VacationRequestEntity, { onDelete: "CASCADE", nullable: true })
	@JoinColumn({ name: "request_id" })
	request?: VacationRequestEntity | null;

	@Column({ name: "read_at", type: "timestamptz", nullable: true })
	readAt!: Date | null;

	@CreateDateColumn({ name: "created_at", type: "timestamptz" })
	createdAt!: Date;
}
