import { loadEnv } from "commoneventframework";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { buildContainer, setContainer } from "../../src/container";
import { closeDataSource, getDataSource } from "../../src/database/data-source";
import { HolidayService } from "../../src/services/HolidayService";
import { loadRecordedHolidays, offlineFetch } from "./holidays";
import { resetToday, testClock } from "./testClock";
import { applyTestEnv } from "./testEnv";

applyTestEnv();

// Same wiring as production, except the clock and the holiday API: tests never depend on the real date,
// the time zone or the network. Every file starts with the recorded real holidays of 2026-2028.
beforeAll(async () => {
	await loadEnv(); // DB host/user/password from .env; the test values above are not overwritten.
	const dataSource = await getDataSource();
	setContainer(
		buildContainer({ dataSource, clock: testClock, holidays: new HolidayService(dataSource, offlineFetch) }),
	);
	await loadRecordedHolidays();
});

beforeEach(resetToday);

afterAll(async () => {
	setContainer(undefined);
	await closeDataSource();
});
