import recorded from "../fixtures/holidays-metropole.json";
import { getDataSource } from "../../src/database/data-source";
import { FetchLike } from "../../src/services/holidayProvider";
import { HolidayService } from "../../src/services/HolidayService";

/** Real answers of https://calendrier.api.gouv.fr/jours-feries/metropole/{year}.json, recorded 2026-12-22. */
export const RECORDED_HOLIDAYS = recorded.years as Record<string, Record<string, string>>;
export const RECORDED_YEARS = Object.keys(RECORDED_HOLIDAYS).map(Number);

type FakeAnswer = { status: number; body?: unknown } | Error;

/**
 * A fake of the holiday API. Each call is recorded in `calls`. Years answer from `answers` when given,
 * else from the recorded fixture, else 404 like the real API outside its window.
 */
export function fakeHolidayApi(answers: Record<number, FakeAnswer> = {}): FetchLike & { calls: string[] } {
	const calls: string[] = [];
	const fake = async (url: string) => {
		calls.push(url);
		const year = Number(/(\d{4})\.json$/.exec(url)?.[1]);
		const answer: FakeAnswer =
			answers[year] ??
			(RECORDED_HOLIDAYS[year] ? { status: 200, body: RECORDED_HOLIDAYS[year] } : { status: 404 });
		if (answer instanceof Error) throw answer;
		return {
			ok: answer.status >= 200 && answer.status < 300,
			status: answer.status,
			json: async () => {
				if (answer.body === undefined) throw new SyntaxError("Unexpected token <");
				return answer.body;
			},
		};
	};
	return Object.assign(fake, { calls });
}

/** Used by the test container: any attempt to reach the real API fails the test loudly. */
export const offlineFetch: FetchLike = async (url) => {
	throw new Error(`Tests must not call the network (${url})`);
};

/** Puts the recorded real holidays (2026-2028) in the test database, replacing whatever was there. */
export async function loadRecordedHolidays(years: number[] = RECORDED_YEARS): Promise<void> {
	const ds = await getDataSource();
	await clearHolidays();
	const results = await new HolidayService(ds, fakeHolidayApi()).sync(years);
	if (results.some((r) => r.status !== "synced"))
		throw new Error(`Could not load holidays: ${JSON.stringify(results)}`);
}

export async function clearHolidays(): Promise<void> {
	const ds = await getDataSource();
	await ds.query("TRUNCATE public_holidays, public_holiday_years");
}
