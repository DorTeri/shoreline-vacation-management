import { describe, expect, it } from "vitest";
import {
	addDays,
	calendarDays,
	isIsoDate,
	isWeekend,
	todayIn,
	weekdayHolidaysIn,
	workingDays,
	workingDaysByMonth,
	workingDaysByYear,
} from "../../src/domain/dates";

describe("dates", () => {
	it("accepts only real YYYY-MM-DD dates", () => {
		expect(isIsoDate("2027-02-28")).toBe(true);
		expect(isIsoDate("2028-02-29")).toBe(true); // leap year
		expect(isIsoDate("2027-02-29")).toBe(false);
		expect(isIsoDate("2027-13-01")).toBe(false);
		expect(isIsoDate("27-01-01")).toBe(false);
		expect(isIsoDate("2027-1-1")).toBe(false);
	});

	it("adds days across month and year boundaries", () => {
		expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
		expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
	});

	it("counts calendar days inclusively (one-day vacation = 1)", () => {
		expect(calendarDays("2027-01-11", "2027-01-11")).toBe(1);
		expect(calendarDays("2027-01-11", "2027-01-17")).toBe(7);
	});

	it("counts working days Monday to Friday", () => {
		expect(isWeekend("2027-01-16")).toBe(true); // Saturday
		expect(isWeekend("2027-01-18")).toBe(false); // Monday
		expect(workingDays("2027-01-11", "2027-01-17")).toBe(5); // Mon..Sun
		expect(workingDays("2027-01-16", "2027-01-17")).toBe(0); // weekend only
	});

	it("splits working days per year for a range crossing New Year", () => {
		// Mon 2027-12-27 .. Fri 2028-01-07
		const byYear = workingDaysByYear("2027-12-27", "2028-01-07");
		expect(byYear.get(2027)).toBe(5);
		expect(byYear.get(2028)).toBe(5);
	});

	it("splits working days by month, and keeps only the asked year", () => {
		// Thu 29 Apr to Tue 4 May 2027: 2 days in April, 2 in May (1 and 2 May are a weekend).
		const spring = workingDaysByMonth("2027-04-29", "2027-05-04", 2027);
		expect(spring).toHaveLength(12);
		expect(spring[3]).toBe(2);
		expect(spring[4]).toBe(2);
		expect(spring.reduce((a, b) => a + b, 0)).toBe(4);
		// Across New Year: only December counts for 2027, only January for 2028.
		expect(workingDaysByMonth("2027-12-30", "2028-01-04", 2027)[11]).toBe(2);
		expect(workingDaysByMonth("2027-12-30", "2028-01-04", 2028)[0]).toBe(2);
		expect(workingDaysByMonth("2027-12-30", "2028-01-04", 2026).every((d) => d === 0)).toBe(true);
	});

	it("counts working days like a day-by-day count, for every start weekday and length", () => {
		const naive = (start: string, end: string) => {
			let count = 0;
			for (let d = start; d <= end; d = addDays(d, 1)) if (!isWeekend(d)) count++;
			return count;
		};
		for (let offset = 0; offset < 7; offset++) {
			const start = addDays("2027-01-04", offset); // Monday + offset
			for (let length = 1; length <= 40; length++) {
				const end = addDays(start, length - 1);
				expect(workingDays(start, end), `${start}..${end}`).toBe(naive(start, end));
			}
		}
		expect(workingDays("2027-01-12", "2027-01-11")).toBe(0); // empty range
	});

	it("handles very long ranges without walking every day", () => {
		const startedAt = performance.now();
		const byYear = workingDaysByYear("2000-01-01", "2099-12-31");
		expect(byYear.size).toBe(100);
		expect(byYear.get(2027)).toBe(261);
		expect(performance.now() - startedAt).toBeLessThan(50);
	});

	it("leaves out public holidays on weekdays, never a weekend holiday twice", () => {
		// 2027: Mon 03-29 Easter Monday, Sat 05-01, Thu 05-06, Sat 05-08, Mon 05-17.
		const holidays = ["2027-03-29", "2027-05-01", "2027-05-06", "2027-05-08", "2027-05-17"];
		expect(workingDays("2027-03-29", "2027-04-02", holidays)).toBe(4);
		expect(workingDays("2027-05-01", "2027-05-09", holidays)).toBe(4); // 8 May is a Saturday
		expect(workingDays("2027-05-06", "2027-05-06", holidays)).toBe(0); // one-day vacation on a holiday
		expect(workingDays("2027-03-30", "2027-04-30", holidays)).toBe(24); // holidays just outside the range
		expect(weekdayHolidaysIn("2027-04-26", "2027-05-31", holidays)).toEqual(["2027-05-06", "2027-05-17"]);
		expect(workingDaysByYear("2027-03-29", "2027-04-02", holidays)).toEqual(new Map([[2027, 4]]));
		expect(workingDaysByMonth("2027-04-26", "2027-05-21", 2027, holidays).slice(3, 5)).toEqual([5, 13]);
	});

	it("counts holidays like a day-by-day count, for any range", () => {
		// Every 3rd day of 2027 a "holiday": many of them on weekends, many on weekdays.
		const holidays: string[] = [];
		for (let d = "2027-01-01"; d <= "2027-12-31"; d = addDays(d, 3)) holidays.push(d);
		const naive = (start: string, end: string) => {
			let count = 0;
			for (let d = start; d <= end; d = addDays(d, 1)) if (!isWeekend(d) && !holidays.includes(d)) count++;
			return count;
		};
		for (let offset = 0; offset < 30; offset += 4) {
			for (let length = 1; length <= 60; length += 7) {
				const start = addDays("2027-02-01", offset);
				const end = addDays(start, length - 1);
				expect(workingDays(start, end, holidays), `${start}..${end}`).toBe(naive(start, end));
			}
		}
	});

	it("stays fast with a century of holidays: only the holidays inside the range are visited", () => {
		const holidays: string[] = [];
		for (let year = 2000; year <= 2099; year++) {
			for (const md of ["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"]) {
				holidays.push(`${year}-${md}`);
			}
		}
		const startedAt = performance.now();
		for (let i = 0; i < 10_000; i++) workingDays("2050-03-01", "2050-03-31", holidays);
		const byYear = workingDaysByYear("2000-01-01", "2099-12-31", holidays);
		expect(byYear.size).toBe(100);
		expect(performance.now() - startedAt).toBeLessThan(200);
	});

	it("computes today in the configured time zone, not UTC", () => {
		const lateUtc = new Date("2026-12-31T23:30:00Z");
		expect(todayIn("UTC", lateUtc)).toBe("2026-12-31");
		expect(todayIn("Europe/Paris", lateUtc)).toBe("2027-01-01");
	});
});
