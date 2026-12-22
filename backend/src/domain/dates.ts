/**
 * Calendar-date helpers. Dates are `YYYY-MM-DD` strings end to end (API, services, DB `date`
 * columns), so no time zone can shift a vacation by one day. Maths is done on UTC midnights.
 */
export type IsoDate = string;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function toUtcMs(date: IsoDate): number {
	const [y, m, d] = date.split("-").map(Number);
	return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): IsoDate {
	return new Date(ms).toISOString().slice(0, 10);
}

/** True for a real calendar date in `YYYY-MM-DD` form (rejects 2026-02-30). */
export function isIsoDate(value: string): boolean {
	return ISO_DATE.test(value) && fromUtcMs(toUtcMs(value)) === value;
}

export function addDays(date: IsoDate, days: number): IsoDate {
	return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Inclusive number of calendar days: a one-day vacation (start = end) is 1. */
export function calendarDays(start: IsoDate, end: IsoDate): number {
	return Math.round((toUtcMs(end) - toUtcMs(start)) / DAY_MS) + 1;
}

export function eachDay(start: IsoDate, end: IsoDate): IsoDate[] {
	const days: IsoDate[] = [];
	for (let ms = toUtcMs(start), last = toUtcMs(end); ms <= last; ms += DAY_MS) {
		days.push(fromUtcMs(ms));
	}
	return days;
}

export function isWeekend(date: IsoDate): boolean {
	const day = new Date(toUtcMs(date)).getUTCDay();
	return day === 0 || day === 6;
}

/** Monday to Friday days in the inclusive range (public holidays are not modelled). */
export function workingDays(start: IsoDate, end: IsoDate): number {
	return eachDay(start, end).filter((d) => !isWeekend(d)).length;
}

/** Working days per calendar year, for ranges that cross New Year (balance is yearly). */
export function workingDaysByYear(start: IsoDate, end: IsoDate): Map<number, number> {
	const result = new Map<number, number>();
	for (const day of eachDay(start, end)) {
		if (isWeekend(day)) continue;
		const year = Number(day.slice(0, 4));
		result.set(year, (result.get(year) ?? 0) + 1);
	}
	return result;
}

/** Inclusive ranges overlap when each starts on or before the other ends. */
export function rangesOverlap(aStart: IsoDate, aEnd: IsoDate, bStart: IsoDate, bEnd: IsoDate): boolean {
	return aStart <= bEnd && bStart <= aEnd;
}

/** Today's calendar date in a given IANA time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): IsoDate {
	// en-CA formats as YYYY-MM-DD.
	return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export interface Clock {
	today(): IsoDate;
}

export function systemClock(timeZone: string): Clock {
	return { today: () => todayIn(timeZone) };
}
