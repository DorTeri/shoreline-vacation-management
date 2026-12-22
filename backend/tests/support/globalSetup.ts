import { applyTestEnv, TEST_ENV } from "./testEnv";

/** Once per test run: create the test database if needed and bring its schema up to date. */
export default async function setup(): Promise<void> {
	applyTestEnv();
	const { loadEnv } = await import("commoneventframework");
	await loadEnv(); // DB host/user/password from .env; test values above are not overwritten.
	const { ensureDatabase } = await import("../../src/database/scripts/createDatabase");
	const { createDataSource } = await import("../../src/database/data-source");

	await ensureDatabase(TEST_ENV.DB_NAME);
	const ds = await createDataSource().initialize();
	await ds.runMigrations({ transaction: "each" });
	await ds.destroy();
}
