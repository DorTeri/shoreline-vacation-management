import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Follow-up to the initial schema, after review:
 * - created_at uses clock_timestamp() everywhere, so rows inserted in one transaction keep their order;
 * - history and notification enum columns get the same CHECK constraints as role and status;
 * - emails are unique case-insensitively (login compares lower-case emails);
 * - the GiST range index, which no query used, becomes a btree index matching the date filters.
 * Value lists are written out on purpose: a migration is a snapshot and must not change when the code does.
 */
export class HardenSchema1766500000000 implements MigrationInterface {
	name = "HardenSchema1766500000000";

	public async up(q: QueryRunner): Promise<void> {
		await q.query(`ALTER TABLE users ALTER COLUMN created_at SET DEFAULT clock_timestamp()`);
		await q.query(`ALTER TABLE vacation_requests ALTER COLUMN created_at SET DEFAULT clock_timestamp()`);
		await q.query(`ALTER TABLE vacation_requests ALTER COLUMN updated_at SET DEFAULT clock_timestamp()`);

		await q.query(`
			ALTER TABLE request_history
				ADD CONSTRAINT chk_history_action CHECK (action IN ('SUBMITTED', 'UPDATED', 'CANCELLED', 'APPROVED', 'REJECTED')),
				ADD CONSTRAINT chk_history_from_status CHECK (from_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
				ADD CONSTRAINT chk_history_to_status CHECK (to_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'))`);
		await q.query(`
			ALTER TABLE notifications
				ADD CONSTRAINT chk_notification_type CHECK (type IN (
					'REQUEST_SUBMITTED', 'REQUEST_UPDATED', 'REQUEST_CANCELLED', 'REQUEST_APPROVED', 'REQUEST_REJECTED'))`);

		await q.query(`ALTER TABLE users DROP CONSTRAINT users_email_key`);
		await q.query(`CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email))`);

		await q.query(`DROP INDEX idx_vacation_requests_range`);
		await q.query(`CREATE INDEX idx_vacation_requests_dates ON vacation_requests (start_date, end_date)`);
	}

	public async down(q: QueryRunner): Promise<void> {
		await q.query(`DROP INDEX idx_vacation_requests_dates`);
		await q.query(
			`CREATE INDEX idx_vacation_requests_range ON vacation_requests USING gist (daterange(start_date, end_date, '[]'))`,
		);
		await q.query(`DROP INDEX uq_users_email_lower`);
		await q.query(`ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email)`);
		await q.query(`ALTER TABLE notifications DROP CONSTRAINT chk_notification_type`);
		await q.query(`
			ALTER TABLE request_history
				DROP CONSTRAINT chk_history_action,
				DROP CONSTRAINT chk_history_from_status,
				DROP CONSTRAINT chk_history_to_status`);
		await q.query(`ALTER TABLE vacation_requests ALTER COLUMN updated_at SET DEFAULT now()`);
		await q.query(`ALTER TABLE vacation_requests ALTER COLUMN created_at SET DEFAULT now()`);
		await q.query(`ALTER TABLE users ALTER COLUMN created_at SET DEFAULT now()`);
	}
}
