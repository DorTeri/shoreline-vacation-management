import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1766400000000 implements MigrationInterface {
	name = "InitialSchema1766400000000";

	public async up(q: QueryRunner): Promise<void> {
		// btree_gist lets a GiST exclusion constraint mix "=" on uuid with "&&" on date ranges.
		await q.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);

		await q.query(`
			CREATE TABLE users (
				id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
				email            varchar(255) NOT NULL UNIQUE,
				full_name        varchar(120) NOT NULL,
				password_hash    varchar(100) NOT NULL,
				role             varchar(20)  NOT NULL CHECK (role IN ('REQUESTER', 'VALIDATOR')),
				annual_allowance integer      NOT NULL DEFAULT 25 CHECK (annual_allowance >= 0),
				created_at       timestamptz  NOT NULL DEFAULT now()
			)`);

		await q.query(`
			CREATE TABLE vacation_requests (
				id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
				user_id        uuid         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
				start_date     date         NOT NULL,
				end_date       date         NOT NULL,
				reason         varchar(500),
				status         varchar(20)  NOT NULL DEFAULT 'PENDING'
				               CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
				reviewer_id    uuid REFERENCES users(id) ON DELETE SET NULL,
				review_comment varchar(500),
				reviewed_at    timestamptz,
				created_at     timestamptz  NOT NULL DEFAULT now(),
				updated_at     timestamptz  NOT NULL DEFAULT now(),
				-- Business rule 1, guaranteed by the database as well.
				CONSTRAINT chk_vacation_dates CHECK (end_date >= start_date),
				-- Business rule 2 under concurrency: no two blocking requests of one user may overlap.
				CONSTRAINT excl_vacation_no_overlap EXCLUDE USING gist (
					user_id WITH =,
					daterange(start_date, end_date, '[]') WITH &&
				) WHERE (status IN ('PENDING', 'APPROVED')),
				-- Business rule 5, guaranteed by the database as well.
				CONSTRAINT chk_rejection_comment CHECK (status <> 'REJECTED' OR length(btrim(review_comment)) > 0)
			)`);
		await q.query(`CREATE INDEX idx_vacation_requests_status ON vacation_requests (status)`);
		await q.query(`CREATE INDEX idx_vacation_requests_user ON vacation_requests (user_id)`);
		await q.query(
			`CREATE INDEX idx_vacation_requests_range ON vacation_requests USING gist (daterange(start_date, end_date, '[]'))`,
		);

		await q.query(`
			CREATE TABLE request_history (
				id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
				request_id  uuid        NOT NULL REFERENCES vacation_requests(id) ON DELETE CASCADE,
				actor_id    uuid        NOT NULL REFERENCES users(id),
				action      varchar(20) NOT NULL,
				from_status varchar(20),
				to_status   varchar(20) NOT NULL,
				comment     varchar(500),
				created_at  timestamptz NOT NULL DEFAULT clock_timestamp()
			)`);
		await q.query(`CREATE INDEX idx_request_history_request ON request_history (request_id, created_at)`);

		await q.query(`
			CREATE TABLE notifications (
				id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
				user_id    uuid         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
				type       varchar(40)  NOT NULL,
				message    varchar(300) NOT NULL,
				request_id uuid REFERENCES vacation_requests(id) ON DELETE CASCADE,
				read_at    timestamptz,
				created_at timestamptz  NOT NULL DEFAULT clock_timestamp()
			)`);
		await q.query(`CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC)`);
		await q.query(`CREATE INDEX idx_notifications_unread ON notifications (user_id) WHERE read_at IS NULL`);
	}

	public async down(q: QueryRunner): Promise<void> {
		await q.query(`DROP TABLE IF EXISTS notifications`);
		await q.query(`DROP TABLE IF EXISTS request_history`);
		await q.query(`DROP TABLE IF EXISTS vacation_requests`);
		await q.query(`DROP TABLE IF EXISTS users`);
	}
}
