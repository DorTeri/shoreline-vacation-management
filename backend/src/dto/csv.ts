import { VacationRequestDto } from "./vacationRequest.dto";

/**
 * Quotes a CSV cell. Cells starting with = + - @ are prefixed with ' so a spreadsheet
 * never evaluates user-typed text (a reason or a comment) as a formula (CSV injection).
 */
export function csvCell(value: string | number | null | undefined): string {
	let text = value === null || value === undefined ? "" : String(value);
	if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
	return `"${text.replace(/"/g, '""')}"`;
}

const HEADER = [
	"Employee",
	"Email",
	"Start date",
	"End date",
	"Calendar days",
	"Working days",
	"Status",
	"Reason",
	"Reviewer",
	"Review comment",
	"Submitted at",
];

export function toRequestsCsv(rows: VacationRequestDto[]): string {
	const lines = rows.map((r) =>
		[
			r.user?.fullName,
			r.user?.email,
			r.startDate,
			r.endDate,
			r.days,
			r.workingDays,
			r.status,
			r.reason,
			r.reviewer?.fullName,
			r.reviewComment,
			r.createdAt,
		]
			.map(csvCell)
			.join(","),
	);
	// BOM so Excel opens accented names correctly.
	return "\uFEFF" + [HEADER.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n";
}
