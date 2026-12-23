import { loadEnv } from "commoneventframework";
import { getEnv } from "../../config/env";
import { ensureDatabase } from "../ensureDatabase";

/** `npm run db:create`. A command-line entry point only: nothing imports this file. */
async function main() {
	await loadEnv();
	const name = getEnv().DB_NAME;
	const created = await ensureDatabase(name);
	console.log(created ? `Database "${name}" created.` : `Database "${name}" already exists.`);
}

main().catch((error) => {
	console.error("Could not create the database:", error.message);
	process.exit(1);
});
