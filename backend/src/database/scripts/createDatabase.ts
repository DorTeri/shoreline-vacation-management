import { loadEnv } from "commoneventframework";
import { Client } from "pg";
import { getEnv } from "../../config/env";

/** Creates the database named in DB_NAME if it does not exist (connects to the `postgres` maintenance DB). */
export async function ensureDatabase(name: string): Promise<boolean> {
	const env = getEnv();
	const client = new Client({
		host: env.DB_HOST,
		port: env.DB_PORT,
		user: env.DB_USER,
		password: env.DB_PASSWORD,
		database: "postgres",
	});
	await client.connect();
	try {
		const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
		if (exists.rowCount) return false;
		await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
		return true;
	} finally {
		await client.end();
	}
}

if (require.main === module) {
	loadEnv()
		.then(async () => {
			const name = getEnv().DB_NAME;
			const created = await ensureDatabase(name);
			console.log(created ? `Database "${name}" created.` : `Database "${name}" already exists.`);
		})
		.catch((error) => {
			console.error("Could not create the database:", error.message);
			process.exit(1);
		});
}
