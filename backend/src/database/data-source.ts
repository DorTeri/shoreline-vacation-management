import "reflect-metadata";
import { types } from "pg";
import { DataSource } from "typeorm";
import { Env, getEnv } from "../config/env";
import {
	HolidayYearEntity,
	NotificationEntity,
	PublicHolidayEntity,
	RequestHistoryEntity,
	UserEntity,
	VacationRequestEntity,
} from "./entities";
import { InitialSchema1766400000000 } from "./migrations/1766400000000-InitialSchema";
import { HardenSchema1766500000000 } from "./migrations/1766500000000-HardenSchema";
import { EmployeeStatus1766600000000 } from "./migrations/1766600000000-EmployeeStatus";
import { PublicHolidays1766700000000 } from "./migrations/1766700000000-PublicHolidays";
import { RejectionCommentNotNull1766800000000 } from "./migrations/1766800000000-RejectionCommentNotNull";

// Keep Postgres `date` (OID 1082) as 'YYYY-MM-DD' instead of a JS Date shifted by the local time zone.
types.setTypeParser(1082, (value: string) => value);

export function createDataSource(env: Env = getEnv()): DataSource {
	return new DataSource({
		type: "postgres",
		host: env.DB_HOST,
		port: env.DB_PORT,
		username: env.DB_USER,
		password: env.DB_PASSWORD,
		database: env.DB_NAME,
		entities: [
			UserEntity,
			VacationRequestEntity,
			RequestHistoryEntity,
			NotificationEntity,
			PublicHolidayEntity,
			HolidayYearEntity,
		],
		// Classes, not globs: works the same under tsx, vitest and the esbuild bundle.
		migrations: [
			InitialSchema1766400000000,
			HardenSchema1766500000000,
			EmployeeStatus1766600000000,
			PublicHolidays1766700000000,
			RejectionCommentNotNull1766800000000,
		],
		synchronize: false,
		logging: env.DB_LOGGING,
	});
}

let initializing: Promise<DataSource> | undefined;

/** One initialized DataSource per process (one per warm Lambda container). */
export function getDataSource(): Promise<DataSource> {
	if (!initializing) {
		initializing = createDataSource()
			.initialize()
			.catch((error) => {
				initializing = undefined;
				throw error;
			});
	}
	return initializing;
}

export async function closeDataSource(): Promise<void> {
	if (initializing) {
		const ds = await initializing;
		initializing = undefined;
		if (ds.isInitialized) await ds.destroy();
	}
}
