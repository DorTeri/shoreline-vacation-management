import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";
import { Role } from "../../domain/enums";

// Column types are always explicit: esbuild/tsx do not emit decorator metadata.
@Entity({ name: "users" })
export class UserEntity {
	@PrimaryGeneratedColumn("uuid")
	id!: string;

	@Column({ type: "varchar", length: 255, unique: true })
	email!: string;

	@Column({ name: "full_name", type: "varchar", length: 120 })
	fullName!: string;

	@Column({ name: "password_hash", type: "varchar", length: 100, select: false })
	passwordHash!: string;

	@Column({ type: "varchar", length: 20 })
	role!: Role;

	@Column({ name: "annual_allowance", type: "integer", default: 25 })
	annualAllowance!: number;

	@CreateDateColumn({ name: "created_at", type: "timestamptz" })
	createdAt!: Date;
}
