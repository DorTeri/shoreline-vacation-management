import { loadEnv } from "commoneventframework";
import { getEnv } from "../../config/env";
import { createDataSource } from "../data-source";
import { printDemoUsers, seed } from "../demoData";

/**
 * `npm run db:seed`: resets the demo data (deletes every user and request first).
 * A command-line entry point only: nothing imports this file, so it never runs inside the server bundle.
 */
async function main() {
	await loadEnv();
	if (getEnv().NODE_ENV === "production") throw new Error("Refusing to reset data in production.");
	const ds = await createDataSource().initialize();
	try {
		await seed(ds);
		console.log("Seeded demo data.");
		printDemoUsers();
	} finally {
		await ds.destroy();
	}
}

main().catch((error) => {
	console.error("Seed failed:", error);
	process.exit(1);
});
