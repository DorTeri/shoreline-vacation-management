import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Feature "public holidays": the synchronized holidays and the years they cover. Nothing else
 * changes: vacation days stay derived from the dates, so existing requests keep their dates,
 * statuses and history.
 */
export class PublicHolidays1766700000000 implements MigrationInterface {
	name = "PublicHolidays1766700000000";

	public async up(q: QueryRunner): Promise<void> {
		await q.query(`
			CREATE TABLE public_holidays (
				date date PRIMARY KEY,
				name varchar(100) NOT NULL CHECK (btrim(name) <> '')
			)`);
		await q.query(`
			CREATE TABLE public_holiday_years (
				year int PRIMARY KEY CHECK (year BETWEEN 2000 AND 2099),
				holiday_count int NOT NULL CHECK (holiday_count >= 0),
				synced_at timestamptz NOT NULL
			)`);
	}

	public async down(q: QueryRunner): Promise<void> {
		await q.query(`DROP TABLE public_holiday_years`);
		await q.query(`DROP TABLE public_holidays`);
	}
}
