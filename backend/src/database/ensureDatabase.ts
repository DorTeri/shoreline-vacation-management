import { Client } from "pg";
import { getEnv } from "../config/env";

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
		try {
			await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
			return true;
		} catch (error) {
			// Another process created it between the check and here (two backends starting at once).
			if (isAlreadyCreated(error)) return false;
			throw error;
		}
	} finally {
		await client.end();
	}
}

/** 42P04 duplicate_database, or 23505 when both CREATE DATABASE statements raced on pg_database's unique index. */
const isAlreadyCreated = (error: unknown) => {
	const code = (error as { code?: unknown } | null)?.code;
	return code === "42P04" || code === "23505";
};
