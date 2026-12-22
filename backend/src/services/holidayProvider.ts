import { z } from "zod";
import { isIsoDate } from "../domain/dates";
import { HOLIDAY_ZONE, PublicHoliday } from "../domain/holidays";

/** Official French government API (no key, no account): `/{zone}/{year}.json` -> { "YYYY-MM-DD": "name" }. */
export const HOLIDAY_API_URL = "https://calendrier.api.gouv.fr/jours-feries";
/** A slow provider must not hold up startup or the sync command for long. */
export const HOLIDAY_FETCH_TIMEOUT_MS = 5000;

/** The part of `fetch` the sync needs, so tests can pass a fake and never reach the network. */
export type FetchLike = (
	url: string,
	init: { signal: AbortSignal; headers: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export type ProviderResult =
	| { kind: "found"; holidays: PublicHoliday[] }
	/** The provider answers 404: it publishes no calendar for that year (it covers about 20 years back, 5 ahead). */
	| { kind: "not_covered" };

/** The provider could not be reached or sent something unusable. Nothing is saved in that case. */
export class HolidayProviderError extends Error {}

const bodySchema = z.record(z.string(), z.string().trim().min(1).max(100));
/** A real year has 11 holidays in metropolitan France; the bounds only reject clearly broken answers. */
const MAX_HOLIDAYS_PER_YEAR = 30;

/** Validates one year's answer: real dates of that year, non-empty names, a sane count. */
export function parseHolidayResponse(year: number, body: unknown): PublicHoliday[] {
	const parsed = bodySchema.safeParse(body);
	if (!parsed.success) throw new HolidayProviderError("the response is not a map of dates to holiday names");
	const holidays = Object.entries(parsed.data).map(([date, name]) => ({ date, name }));
	if (holidays.length === 0 || holidays.length > MAX_HOLIDAYS_PER_YEAR) {
		throw new HolidayProviderError(`the response lists ${holidays.length} holidays`);
	}
	const wrong = holidays.find((h) => !isIsoDate(h.date) || !h.date.startsWith(`${year}-`));
	if (wrong) throw new HolidayProviderError(`"${wrong.date}" is not a date in ${year}`);
	return holidays.sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchHolidayYear(
	year: number,
	fetchImpl: FetchLike = fetch as unknown as FetchLike,
	timeoutMs = HOLIDAY_FETCH_TIMEOUT_MS,
): Promise<ProviderResult> {
	let response: Awaited<ReturnType<FetchLike>>;
	try {
		response = await fetchImpl(`${HOLIDAY_API_URL}/${HOLIDAY_ZONE}/${year}.json`, {
			signal: AbortSignal.timeout(timeoutMs),
			headers: { Accept: "application/json" },
		});
	} catch (error) {
		const timedOut = error instanceof Error && error.name === "TimeoutError";
		throw new HolidayProviderError(
			timedOut ? `no answer within ${timeoutMs / 1000}s` : `network error (${(error as Error).message})`,
		);
	}
	if (response.status === 404) return { kind: "not_covered" };
	if (!response.ok) throw new HolidayProviderError(`the provider answered HTTP ${response.status}`);

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new HolidayProviderError("the response is not valid JSON");
	}
	return { kind: "found", holidays: parseHolidayResponse(year, body) };
}
