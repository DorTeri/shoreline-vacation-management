import { loadEnv } from "commoneventframework";
import { getEnv } from "../../config/env";
import { isSupportedYear, todayIn } from "../../domain/dates";
import { HOLIDAY_ZONE } from "../../domain/holidays";
import { HolidayService } from "../../services/HolidayService";
import { describeSync, startupHolidayYears } from "../../startup";
import { createDataSource } from "../data-source";

/**
 * `npm run db:sync-holidays [-- 2025 2026 ...]`: imports the public holidays of the given years (default:
 * this year and the next) from the official API. Safe to repeat. Exits with 1 when a year could not be
 * imported, leaving that year's stored holidays as they were.
 */
async function main() {
	await loadEnv();
	const args = process.argv.slice(2);
	const years = args.length ? args.map(Number) : startupHolidayYears(todayIn(getEnv().APP_TIMEZONE));
	const invalid = args.filter((_, i) => !Number.isInteger(years[i]) || !isSupportedYear(years[i]));
	if (invalid.length) throw new Error(`Not a supported year (2000-2099): ${invalid.join(", ")}`);

	const ds = await createDataSource().initialize();
	try {
		console.log(`Public holidays, zone "${HOLIDAY_ZONE}", years ${years.join(", ")}:`);
		const results = await new HolidayService(ds).sync(years);
		for (const r of results) console.log(`  ${r.year}: ${describeSync(r)}`);
		if (results.some((r) => r.status !== "synced")) process.exitCode = 1;
	} finally {
		await ds.destroy();
	}
}

main().catch((error) => {
	console.error("Holiday sync failed:", error.message);
	process.exit(1);
});
