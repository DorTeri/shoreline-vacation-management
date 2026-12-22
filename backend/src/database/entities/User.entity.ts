import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";
import { Role } from "../../domain/enums";
import { DEFAULT_ANNUAL_ALLOWANCE } from "../../domain/limits";

// Column types are always explicit: esbuild/tsx do not emit decorator metadata.
@Entity({ name: "users" })
export class UserEntity {
	@PrimaryGeneratedColumn("uuid")
	id!: string;

	/** Stored lower-case; unique case-insensitively (index uq_users_email_lower). */
	@Column({ type: "varchar", length: 255 })
	email!: string;

	@Column({ name: "full_name", type: "varchar", length: 120 })
	fullName!: string;

	@Column({ name: "password_hash", type: "varchar", length: 100, select: false })
	passwordHash!: string;

	@Column({ type: "varchar", length: 20 })
	role!: Role;

	@Column({ name: "annual_allowance", type: "integer", default: DEFAULT_ANNUAL_ALLOWANCE })
	annualAllowance!: number;

	/** Deactivated accounts keep their data but can no longer sign in or use an existing token. */
	@Column({ name: "is_active", type: "boolean", default: true })
	isActive!: boolean;

	@CreateDateColumn({ name: "created_at", type: "timestamptz" })
	createdAt!: Date;
}
