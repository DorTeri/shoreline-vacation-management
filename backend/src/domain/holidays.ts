import { IsoDate, maxDate, minDate, weekdayHolidaysIn, workingDays, workingDaysByMonth, yearsOf } from "./dates";
import { HolidaysUnavailableError } from "./errors";

/**
 * Feature "public holidays". One calendar for the whole app: metropolitan France, the zone of the
 * default APP_TIMEZONE (Europe/Paris), as published by the French government
 * (https://calendrier.api.gouv.fr/jours-feries/). Every holiday it lists is a non-working day here.
 */
export const HOLIDAY_ZONE = "metropole";

export interface PublicHoliday {
	date: IsoDate;
	name: string;
}

/**
 * The public holidays known for a span of years, and which of those years have been synchronized.
 * Every count goes through here, so a year without data is an error, never a year without holidays.
 */
export class HolidayCalendar {
	private readonly dates: IsoDate[];
	private readonly names: Map<IsoDate, string>;

	/** `holidays` in any order; `syncedYears` = years whose holidays were imported (even if none fell in range). */
	constructor(
		holidays: readonly PublicHoliday[],
		private readonly syncedYears: ReadonlySet<number>,
	) {
		const sorted = [...holidays].sort((a, b) => a.date.localeCompare(b.date));
		this.dates = sorted.map((h) => h.date);
		this.names = new Map(sorted.map((h) => [h.date, h.name]));
	}

	/** Years the range touches whose holidays are unknown. */
	missingYears(start: IsoDate, end: IsoDate): number[] {
		return yearsOf(start, end).filter((year) => !this.syncedYears.has(year));
	}

	private require(start: IsoDate, end: IsoDate): void {
		const missing = this.missingYears(start, end);
		if (missing.length) throw new HolidaysUnavailableError(missing);
	}

	/** Chargeable vacation days of the range; throws when a year it touches has no holiday data. */
	workingDays(start: IsoDate, end: IsoDate): number {
		this.require(start, end);
		return workingDays(start, end, this.dates);
	}

	/** Same, but `null` instead of an error: for lists, where one unknown year must not hide the rest. */
	workingDaysOrNull(start: IsoDate, end: IsoDate): number | null {
		return this.missingYears(start, end).length ? null : workingDays(start, end, this.dates);
	}

	/** Chargeable days of the range that fall in `year`. Needs only that year's holidays. */
	workingDaysInYear(start: IsoDate, end: IsoDate, year: number): number {
		const from = maxDate(start, `${year}-01-01`);
		const to = minDate(end, `${year}-12-31`);
		return from <= to ? this.workingDays(from, to) : 0;
	}

	/** Chargeable days per year of the range (a range crossing New Year is split). Needs every year. */
	workingDaysByYear(start: IsoDate, end: IsoDate): Map<number, number> {
		this.require(start, end); // names every missing year at once
		const result = new Map<number, number>();
		for (const year of yearsOf(start, end)) {
			const days = this.workingDaysInYear(start, end, year);
			if (days > 0) result.set(year, days);
		}
		return result;
	}

	/** Chargeable days in each month of `year` (index 0 = January). Needs only that year's holidays. */
	workingDaysByMonth(start: IsoDate, end: IsoDate, year: number): number[] {
		this.require(`${year}-01-01`, `${year}-12-31`);
		return workingDaysByMonth(start, end, year, this.dates);
	}

	/** Holidays inside the inclusive range, weekends included (the calendar shows them all). */
	holidaysBetween(from: IsoDate, to: IsoDate): PublicHoliday[] {
		return this.dates.filter((d) => d >= from && d <= to).map((date) => ({ date, name: this.names.get(date)! }));
	}

	/** Holidays inside the range that fall on a weekday: the ones that are not deducted. */
	weekdayHolidaysBetween(from: IsoDate, to: IsoDate): PublicHoliday[] {
		return weekdayHolidaysIn(from, to, this.dates).map((date) => ({ date, name: this.names.get(date)! }));
	}
}
