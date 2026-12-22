import { loadEnv } from "commoneventframework";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { buildContainer, setContainer } from "../../src/container";
import { closeDataSource, getDataSource } from "../../src/database/data-source";
import { resetToday, testClock } from "./testClock";
import { applyTestEnv } from "./testEnv";

applyTestEnv();

// Same wiring as production, except the clock: tests never depend on the real date or time zone.
beforeAll(async () => {
	await loadEnv(); // DB host/user/password from .env; the test values above are not overwritten.
	setContainer(buildContainer({ dataSource: await getDataSource(), clock: testClock }));
});

beforeEach(resetToday);

afterAll(async () => {
	setContainer(undefined);
	await closeDataSource();
});
