import {
	Column,
	CreateDateColumn,
	Entity,
	JoinColumn,
	ManyToOne,
	PrimaryGeneratedColumn,
	UpdateDateColumn,
} from "typeorm";
import { RequestStatus } from "../../domain/enums";
import { IsoDate } from "../../domain/dates";
import { UserEntity } from "./User.entity";
import { MAX_TEXT_LENGTH } from "../../domain/limits";

@Entity({ name: "vacation_requests" })
export class VacationRequestEntity {
	@PrimaryGeneratedColumn("uuid")
	id!: string;

	@Column({ name: "user_id", type: "uuid" })
	userId!: string;

	@ManyToOne(() => UserEntity, { onDelete: "CASCADE" })
	@JoinColumn({ name: "user_id" })
	user?: UserEntity;

	/** `date` columns stay `YYYY-MM-DD` strings (see the pg type parser in data-source.ts). */
	@Column({ name: "start_date", type: "date" })
	startDate!: IsoDate;

	@Column({ name: "end_date", type: "date" })
	endDate!: IsoDate;

	@Column({ type: "varchar", length: MAX_TEXT_LENGTH.reason, nullable: true })
	reason!: string | null;

	@Column({ type: "varchar", length: 20, default: RequestStatus.PENDING })
	status!: RequestStatus;

	@Column({ name: "reviewer_id", type: "uuid", nullable: true })
	reviewerId!: string | null;

	@ManyToOne(() => UserEntity, { onDelete: "SET NULL", nullable: true })
	@JoinColumn({ name: "reviewer_id" })
	reviewer?: UserEntity | null;

	@Column({ name: "review_comment", type: "varchar", length: MAX_TEXT_LENGTH.reviewComment, nullable: true })
	reviewComment!: string | null;

	@Column({ name: "reviewed_at", type: "timestamptz", nullable: true })
	reviewedAt!: Date | null;

	@CreateDateColumn({ name: "created_at", type: "timestamptz" })
	createdAt!: Date;

	@UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
	updatedAt!: Date;
}
