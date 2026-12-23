import { ChildProcess, execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import * as path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDataSource } from "../../src/database/data-source";
import { todayIn } from "../../src/domain/dates";
import { HolidayService } from "../../src/services/HolidayService";
import { startupHolidayYears } from "../../src/startup";
import { call } from "../support/api";
import { createRequester, createValidator, day, resetDatabase } from "../support/fixtures";
import { fakeHolidayApi, loadRecordedHolidays, RECORDED_HOLIDAYS } from "../support/holidays";
import { TEST_ENV } from "../support/testEnv";

const BACKEND = path.resolve(__dirname, "../..");
const BUNDLE = path.join(BACKEND, "dist", "index.js");
const PORT = 3899;
const TABLES = [
	"users",
	"vacation_requests",
	"request_history",
	"notifications",
	"public_holidays",
	"public_holiday_years",
];

/** Row count and a hash of every row, per table: any deleted, added or changed row changes it. */
async function fingerprint(): Promise<Record<string, string>> {
	const ds = await getDataSource();
	const result: Record<string, string> = {};
	for (const table of TABLES) {
		const [row] = await ds.query(
			`SELECT count(*)::int AS n, md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) AS h FROM ${table} t`,
		);
		result[table] = `${row.n}:${row.h}`;
	}
	return result;
}

/** Starts `node dist/index.js --local <port>` (the README's way to run the build) and waits until it listens. */
function startBundle(): Promise<{ child: ChildProcess; output: string[] }> {
	const output: string[] = [];
	const child = spawn(process.execPath, [BUNDLE, "--local", String(PORT)], {
		cwd: BACKEND,
		env: { ...process.env, ...TEST_ENV, NODE_ENV: "development" },
	});
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error(`bundle did not start:\n${output.join("")}`)), 60_000);
		const onData = (chunk: Buffer) => {
			output.push(chunk.toString());
			if (output.join("").includes(`Server is running on http://localhost:${PORT}`)) {
				clearTimeout(timer);
				resolve({ child, output });
			}
		};
		child.stdout.on("data", onData);
		child.stderr.on("data", onData);
		child.on("exit", (code) => {
			clearTimeout(timer);
			reject(new Error(`bundle exited with ${code}:\n${output.join("")}`));
		});
	});
}

const stop = (child: ChildProcess) =>
	new Promise<void>((resolve) => {
		if (child.exitCode !== null) return resolve();
		child.removeAllListeners("exit");
		child.once("exit", () => resolve());
		child.kill();
	});

/**
 * Regression: the bundle used to run the `db:seed` and `db:create` command-line code on every start
 * (`require.main === module` is true for every module inlined into one file), which wiped the data.
 */
describe("Built backend (cef-build bundle)", () => {
	beforeAll(() => {
		execFileSync(process.execPath, [require.resolve("commoneventframework/dist/script/build.js")], {
			cwd: BACKEND,
			stdio: "pipe",
		});
	}, 120_000);

	afterAll(async () => {
		await resetDatabase();
		await loadRecordedHolidays();
	});

	it("contains no command-line entry code", () => {
		const bundle = readFileSync(BUNDLE, "utf8");
		expect(bundle).not.toContain("require.main === module");
		expect(bundle).not.toContain("Seeded demo data.");
		expect(bundle).not.toContain("TRUNCATE notifications");
	});

	it("keeps every row of a populated database across two starts", async () => {
		await resetDatabase();
		const validator = await createValidator();
		const alice = await createRequester({ annualAllowance: 30 });
		const bob = await createRequester();
		const submit = (token: string, startDate: string, endDate: string) =>
			call("POST", "/requests", { token, body: { startDate, endDate, reason: "Bundle check" } });
		const a = await submit(alice.token, day(14), day(16));
		const b = await submit(alice.token, day(30), day(31));
		await submit(bob.token, day(20), day(22));
		expect((await call("POST", `/requests/${a.body.id}/approve`, { token: validator.token })).status).toBe(200);
		expect(
			(await call("POST", `/requests/${b.body.id}/reject`, { token: validator.token, body: { comment: "No" } }))
				.status,
		).toBe(200);

		// The bundle runs on the real date: make sure the years it checks are already there, so it never calls the API.
		const years = startupHolidayYears(todayIn(TEST_ENV.APP_TIMEZONE));
		const answers = Object.fromEntries(
			// A year outside the recording (from 2028 on) gets a one-day answer: an empty one would be refused.
			years.map((y) => [y, { status: 200, body: RECORDED_HOLIDAYS[y] ?? { [`${y}-01-01`]: "1er janvier" } }]),
		) as Parameters<typeof fakeHolidayApi>[0];
		const synced = await new HolidayService(await getDataSource(), fakeHolidayApi(answers)).sync(years);
		expect(synced.map((r) => r.status)).toEqual(years.map(() => "synced"));

		const before = await fingerprint();
		expect(before.users.startsWith("3:")).toBe(true);
		expect(before.vacation_requests.startsWith("3:")).toBe(true);

		for (let start = 0; start < 2; start++) {
			const { child, output } = await startBundle();
			try {
				const health = await fetch(`http://localhost:${PORT}/health`);
				expect(health.status).toBe(200);
				const log = output.join("");
				expect(log).toContain("existing data kept");
				expect(log).not.toContain("Seeded demo data");
				expect(log).not.toMatch(/\d+ imported|FAILED/); // only "already imported": no API call
			} finally {
				await stop(child);
			}
			expect(await fingerprint()).toEqual(before);
		}
	}, 120_000);
});
