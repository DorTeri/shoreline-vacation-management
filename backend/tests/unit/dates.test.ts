import { describe, expect, it } from "vitest";
import {
	addDays,
	calendarDays,
	isIsoDate,
	isWeekend,
	todayIn,
	workingDays,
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

	it("computes today in the configured time zone, not UTC", () => {
		const lateUtc = new Date("2026-12-31T23:30:00Z");
		expect(todayIn("UTC", lateUtc)).toBe("2026-12-31");
		expect(todayIn("Europe/Paris", lateUtc)).toBe("2027-01-01");
	});
});
