import { describe, expect, it } from "vitest";
import { HolidaysUnavailableError } from "../../src/domain/errors";
import { HolidayCalendar } from "../../src/domain/holidays";
import { parseHolidayResponse } from "../../src/services/holidayProvider";
import { RECORDED_HOLIDAYS } from "../support/holidays";

const fromRecorded = (...years: number[]) =>
	new HolidayCalendar(
		years.flatMap((y) => Object.entries(RECORDED_HOLIDAYS[y]).map(([date, name]) => ({ date, name }))),
		new Set(years),
	);

describe("HolidayCalendar", () => {
	it("counts with the real 2027 holidays", () => {
		const calendar = fromRecorded(2027);
		expect(calendar.workingDays("2027-03-29", "2027-04-02")).toBe(4);
		expect(calendar.weekdayHolidaysBetween("2027-05-01", "2027-05-09")).toEqual([
			{ date: "2027-05-06", name: "Ascension" },
		]);
		expect(calendar.holidaysBetween("2027-05-01", "2027-05-09").map((h) => h.date)).toEqual([
			"2027-05-01",
			"2027-05-06",
			"2027-05-08",
		]);
	});

	it("refuses a year it does not know, instead of counting it as a year without holidays", () => {
		const calendar = fromRecorded(2027);
		expect(() => calendar.workingDays("2027-12-27", "2028-01-07")).toThrow(HolidaysUnavailableError);
		expect(calendar.missingYears("2027-12-27", "2028-01-07")).toEqual([2028]);
		expect(calendar.workingDaysOrNull("2027-12-27", "2028-01-07")).toBeNull();
		// Only the year asked for is needed.
		expect(calendar.workingDaysInYear("2027-12-27", "2028-01-07", 2027)).toBe(5);
		expect(() => calendar.workingDaysInYear("2027-12-27", "2028-01-07", 2028)).toThrow(HolidaysUnavailableError);
	});

	it("treats a synchronized year as known even when the range holds no holiday", () => {
		const calendar = new HolidayCalendar([], new Set([2027]));
		expect(calendar.workingDays("2027-06-07", "2027-06-11")).toBe(5);
	});
});

describe("Holiday API response validation", () => {
	it("accepts the real answer and sorts it", () => {
		const parsed = parseHolidayResponse(2027, RECORDED_HOLIDAYS[2027]);
		expect(parsed).toHaveLength(11);
		expect(parsed[0]).toEqual({ date: "2027-01-01", name: "1er janvier" });
	});

	it.each([
		["not an object", "<html>"],
		["a date of another year", { "2028-01-01": "1er janvier" }],
		["an impossible date", { "2027-02-30": "?" }],
		["an empty name", { "2027-01-01": "" }],
		["no holidays", {}],
		[
			"far too many holidays",
			Object.fromEntries(
				Array.from({ length: 40 }, (_, i) => [
					`2027-01-${String((i % 28) + 1).padStart(2, "0")}${i >= 28 ? "x" : ""}`,
					"x",
				]),
			),
		],
	])("rejects %s", (_label, body) => {
		expect(() => parseHolidayResponse(2027, body)).toThrow();
	});
});
