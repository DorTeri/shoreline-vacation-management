import { afterAll } from "vitest";
import { closeDataSource } from "../../src/database/data-source";
import { applyTestEnv } from "./testEnv";

applyTestEnv();

afterAll(async () => {
	await closeDataSource();
});
