import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Feature "employee management": accounts can be deactivated instead of deleted, so their requests,
 * history and notifications stay. Every existing user starts active.
 */
export class EmployeeStatus1766600000000 implements MigrationInterface {
	name = "EmployeeStatus1766600000000";

	public async up(q: QueryRunner): Promise<void> {
		await q.query(`ALTER TABLE users ADD COLUMN is_active boolean NOT NULL DEFAULT true`);
	}

	public async down(q: QueryRunner): Promise<void> {
		await q.query(`ALTER TABLE users DROP COLUMN is_active`);
	}
}
