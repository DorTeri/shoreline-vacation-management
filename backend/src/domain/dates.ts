/**
 * Calendar-date helpers. Dates are `YYYY-MM-DD` strings end to end (API, services, DB `date`
 * columns), so no time zone can shift a vacation by one day. Maths is done on UTC midnights.
 */
export type IsoDate = string;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Technical input bound, not a business rule: keeps date maths and yearly balances in a sane range. */
export const SUPPORTED_YEARS = { min: 2000, max: 2099 } as const;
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

export function isSupportedYear(year: number): boolean {
	return year >= SUPPORTED_YEARS.min && year <= SUPPORTED_YEARS.max;
}

export function addDays(date: IsoDate, days: number): IsoDate {
	return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Inclusive number of calendar days: a one-day vacation (start = end) is 1. */
export function calendarDays(start: IsoDate, end: IsoDate): number {
	return Math.round((toUtcMs(end) - toUtcMs(start)) / DAY_MS) + 1;
}

/** 0 = Sunday … 6 = Saturday. */
function dayOfWeek(date: IsoDate): number {
	return new Date(toUtcMs(date)).getUTCDay();
}

export function isWeekend(date: IsoDate): boolean {
	const day = dayOfWeek(date);
	return day === 0 || day === 6;
}

/**
 * Monday to Friday days in the inclusive range (public holidays are not modelled).
 * Constant time: every full week has 5 working days, then at most 6 leftover days are checked.
 */
export function workingDays(start: IsoDate, end: IsoDate): number {
	const total = calendarDays(start, end);
	if (total <= 0) return 0;
	const fullWeeks = Math.floor(total / 7);
	let count = fullWeeks * 5;
	const firstDay = dayOfWeek(start);
	for (let i = 0; i < total % 7; i++) {
		const day = (firstDay + i) % 7;
		if (day !== 0 && day !== 6) count++;
	}
	return count;
}

/** Working days per calendar year, for ranges that cross New Year (balance is yearly). One step per year. */
export function workingDaysByYear(start: IsoDate, end: IsoDate): Map<number, number> {
	const result = new Map<number, number>();
	const lastYear = Number(end.slice(0, 4));
	for (let year = Number(start.slice(0, 4)); year <= lastYear; year++) {
		const from = maxDate(start, `${year}-01-01`);
		const to = minDate(end, `${year}-12-31`);
		const days = workingDays(from, to);
		if (days > 0) result.set(year, days);
	}
	return result;
}

/**
 * Working days of the range that fall in each month of `year` (index 0 = January), for the monthly
 * chart of the validator overview. A range crossing a month or year boundary is split, never double counted.
 */
export function workingDaysByMonth(start: IsoDate, end: IsoDate, year: number): number[] {
	const result: number[] = [];
	for (let month = 1; month <= 12; month++) {
		const first = `${year}-${String(month).padStart(2, "0")}-01`;
		const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
		const from = maxDate(start, first);
		const to = minDate(end, addDays(next, -1));
		result.push(from <= to ? workingDays(from, to) : 0);
	}
	return result;
}

function maxDate(a: IsoDate, b: IsoDate): IsoDate {
	return a > b ? a : b;
}

function minDate(a: IsoDate, b: IsoDate): IsoDate {
	return a < b ? a : b;
}

/** Today's calendar date in a given IANA time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): IsoDate {
	// en-CA formats as YYYY-MM-DD.
	return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
		now,
	);
}

export interface Clock {
	today(): IsoDate;
}

export function systemClock(timeZone: string): Clock {
	return { today: () => todayIn(timeZone) };
}
