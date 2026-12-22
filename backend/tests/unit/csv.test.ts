import { describe, expect, it } from "vitest";
import { csvCell, toRequestsCsv } from "../../src/dto/csv";

describe("CSV export", () => {
	it("quotes cells and doubles inner quotes", () => {
		expect(csvCell('He said "hi", then left')).toBe('"He said ""hi"", then left"');
		expect(csvCell(null)).toBe('""');
		expect(csvCell(3)).toBe('"3"');
	});

	it("neutralises spreadsheet formulas (CSV injection)", () => {
		expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe('"\'=HYPERLINK(""http://evil"")"');
		expect(csvCell("+1")).toBe("\"'+1\"");
		expect(csvCell("@SUM(A1)")).toBe("\"'@SUM(A1)\"");
	});

	it("writes a header row even when empty", () => {
		const csv = toRequestsCsv([]);
		expect(csv.startsWith("\uFEFF\"Employee\"")).toBe(true);
		expect(csv.trim().split("\r\n")).toHaveLength(1);
	});
});
