import { describe, expect, it } from "vitest";
import {
	addDays,
	calendarDays,
	eachDay,
	isIsoDate,
	isWeekend,
	rangesOverlap,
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
		expect(eachDay("2027-01-30", "2027-02-02")).toEqual(["2027-01-30", "2027-01-31", "2027-02-01", "2027-02-02"]);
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

	it("detects overlaps of inclusive ranges, including touching edges", () => {
		expect(rangesOverlap("2027-01-01", "2027-01-05", "2027-01-05", "2027-01-10")).toBe(true);
		expect(rangesOverlap("2027-01-01", "2027-01-05", "2027-01-06", "2027-01-10")).toBe(false);
		expect(rangesOverlap("2027-01-01", "2027-01-31", "2027-01-10", "2027-01-11")).toBe(true);
	});

	it("computes today in the configured time zone, not UTC", () => {
		const lateUtc = new Date("2026-12-31T23:30:00Z");
		expect(todayIn("UTC", lateUtc)).toBe("2026-12-31");
		expect(todayIn("Europe/Paris", lateUtc)).toBe("2027-01-01");
	});
});
