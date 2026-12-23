import { DataSource } from "typeorm";
import { Env, getEnv } from "./config/env";
import { getDataSource } from "./database/data-source";
import { ensureDatabase } from "./database/ensureDatabase";
import { printDemoUsers, seedIfEmpty } from "./database/demoData";
import { todayIn } from "./domain/dates";
import { FetchLike } from "./services/holidayProvider";
import { HolidayService, HolidaySyncResult } from "./services/HolidayService";

export interface StartupReport {
	databaseCreated: boolean;
	migrationsApplied: string[];
	seeded: boolean;
	/** Holiday years checked at startup: already there, or the result of syncing them now. */
	holidays: Array<{ year: number; status: "already_synced" } | HolidaySyncResult>;
}

interface StartupOptions {
	/** Defaults to the app's DataSource. Tests pass theirs. */
	dataSource?: DataSource;
	/** Defaults to the real `fetch`. Tests pass a fake: they never reach the network. */
	fetchImpl?: FetchLike;
	/** Whether to create the database when it is missing (needs the `postgres` maintenance DB). */
	createDatabase?: boolean;
	today?: string;
	/** Defaults to the loaded configuration. Tests pass NODE_ENV=production to check nothing is seeded. */
	env?: Pick<Env, "NODE_ENV" | "DB_NAME" | "APP_TIMEZONE">;
	log?: (line: string) => void;
}

/** Years the app needs holidays for without anyone running a command: this one and the next. */
export const startupHolidayYears = (today: string): number[] => {
	const year = Number(today.slice(0, 4));
	return [year, year + 1];
};

/**
 * Local start (`npm start` / `npm run dev`), once before the server accepts requests:
 * 1. create the database if missing and connect, 2. apply pending migrations, 3. add the demo data if the
 * database has no users (never in production, never over existing data), 4. import the public holidays of
 * this year and the next if they are missing. Every step is safe to repeat. A holiday failure is reported
 * and the server still starts: what is stored is kept, and calculations that need a missing year answer
 * 503 HOLIDAYS_UNAVAILABLE until a later start or `npm run db:sync-holidays` imports it.
 *
 * Lambda does not run this per request or per cold start: there, the same steps are deploy-time
 * commands (`db:migrate`, `db:sync-holidays`), see docs/ARCHITECTURE.md (section 9).
 */
export async function initialize(options: StartupOptions = {}): Promise<StartupReport> {
	const env = options.env ?? getEnv();
	const log = options.log ?? ((line: string) => console.log(`[startup] ${line}`));

	const databaseCreated = options.createDatabase === false ? false : await ensureDatabase(env.DB_NAME);
	if (databaseCreated) log(`created database "${env.DB_NAME}"`);
	const ds = options.dataSource ?? (await getDataSource());

	// Two backends starting at once on a fresh database would run the same migrations side by side (and one
	// would fail on "already exists"). A session advisory lock makes the second wait, then find nothing to do.
	const { applied, seeded } = await withStartupLock(ds, async () => {
		const applied = await ds.runMigrations({ transaction: "each" });
		log(applied.length ? `applied migrations: ${applied.map((m) => m.name).join(", ")}` : "schema is up to date");

		let seeded = false;
		if (env.NODE_ENV === "production") {
			log("production: no demo data is added");
		} else {
			seeded = await seedIfEmpty(ds);
			if (seeded) {
				log("new database: added the demo data");
				printDemoUsers(log);
			} else {
				log("existing data kept (demo data is only added to an empty database)");
			}
		}
		return { applied, seeded };
	});

	const service = new HolidayService(ds, options.fetchImpl);
	const wanted = startupHolidayYears(options.today ?? todayIn(env.APP_TIMEZONE));
	const synced = new Set(await service.syncedYears());
	const missing = wanted.filter((year) => !synced.has(year));
	const results = missing.length ? await service.sync(missing) : [];
	const holidays = wanted.map(
		(year) => results.find((r) => r.year === year) ?? { year, status: "already_synced" as const },
	);
	for (const h of holidays) log(`public holidays ${h.year}: ${describeSync(h)}`);

	return { databaseCreated, migrationsApplied: applied.map((m) => m.name), seeded, holidays };
}

export function describeSync(result: { status: "already_synced" } | HolidaySyncResult): string {
	switch (result.status) {
		case "already_synced":
			return "already imported";
		case "synced":
			return `${result.holidayCount} imported${result.changed ? "" : " (unchanged)"}`;
		case "not_covered":
			return `the provider publishes no calendar for this year${result.keptCount ? `, kept the ${result.keptCount} stored` : ""}`;
		case "failed":
			return `FAILED (${result.reason})${result.keptCount ? `, kept the ${result.keptCount} stored` : ", none stored"}`;
	}
}

/** Runs `work` while holding a database-wide advisory lock, on a connection of its own, released in all cases. */
async function withStartupLock<T>(ds: DataSource, work: () => Promise<T>): Promise<T> {
	const runner = ds.createQueryRunner();
	await runner.connect();
	try {
		await runner.query("SELECT pg_advisory_lock(hashtext('vacation_api_startup'))");
		try {
			return await work();
		} finally {
			await runner.query("SELECT pg_advisory_unlock(hashtext('vacation_api_startup'))");
		}
	} finally {
		await runner.release();
	}
}
