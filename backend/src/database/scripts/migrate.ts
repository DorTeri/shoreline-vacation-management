import { loadEnv } from "commoneventframework";
import { createDataSource } from "../data-source";

async function main() {
	await loadEnv();
	const ds = await createDataSource().initialize();
	try {
		const revert = process.argv.includes("--revert");
		if (revert) {
			await ds.undoLastMigration();
			console.log("Reverted the last migration.");
		} else {
			const applied = await ds.runMigrations({ transaction: "each" });
			console.log(applied.length ? `Applied: ${applied.map((m) => m.name).join(", ")}` : "Schema is up to date.");
		}
	} finally {
		await ds.destroy();
	}
}

main().catch((error) => {
	console.error("Migration failed:", error);
	process.exit(1);
});
