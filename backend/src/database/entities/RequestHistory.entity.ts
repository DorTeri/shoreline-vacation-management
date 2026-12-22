import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { HistoryAction, RequestStatus } from "../../domain/enums";
import { UserEntity } from "./User.entity";
import { VacationRequestEntity } from "./VacationRequest.entity";

/** Audit trail: one row per state change of a vacation request. */
@Entity({ name: "request_history" })
export class RequestHistoryEntity {
	@PrimaryGeneratedColumn("uuid")
	id!: string;

	@Column({ name: "request_id", type: "uuid" })
	requestId!: string;

	@ManyToOne(() => VacationRequestEntity, { onDelete: "CASCADE" })
	@JoinColumn({ name: "request_id" })
	request?: VacationRequestEntity;

	@Column({ name: "actor_id", type: "uuid" })
	actorId!: string;

	@ManyToOne(() => UserEntity)
	@JoinColumn({ name: "actor_id" })
	actor?: UserEntity;

	@Column({ type: "varchar", length: 20 })
	action!: HistoryAction;

	@Column({ name: "from_status", type: "varchar", length: 20, nullable: true })
	fromStatus!: RequestStatus | null;

	@Column({ name: "to_status", type: "varchar", length: 20 })
	toStatus!: RequestStatus;

	@Column({ type: "varchar", length: 500, nullable: true })
	comment!: string | null;

	@CreateDateColumn({ name: "created_at", type: "timestamptz" })
	createdAt!: Date;
}
