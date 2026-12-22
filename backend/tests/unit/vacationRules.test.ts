import { describe, expect, it } from "vitest";
import { RequestStatus, Role } from "../../src/domain/enums";
import { BusinessRuleError, ConflictError, DomainError, ForbiddenError } from "../../src/domain/errors";
import {
	assertCalendarRange,
	assertCanReview,
	assertEditableByOwner,
	assertNoOverlap,
	assertNotInPast,
	assertRejectionComment,
	assertReviewable,
	assertValidRange,
	assertWithinBalance,
} from "../../src/domain/vacationRules";

/** Runs fn and returns the DomainError it throws (fails the test if it does not throw one). */
function caught(fn: () => unknown): DomainError {
	try {
		fn();
	} catch (error) {
		if (error instanceof DomainError) return error;
		throw error;
	}
	throw new Error("expected a DomainError");
}

describe("Rule 1: end date on or after start date", () => {
	it("allows a one-day vacation", () => {
		expect(() => assertValidRange("2027-01-11", "2027-01-11")).not.toThrow();
	});
	it("allows a multi-day vacation", () => {
		expect(() => assertValidRange("2027-01-11", "2027-01-15")).not.toThrow();
	});
	it("rejects an end date before the start date", () => {
		const error = caught(() => assertValidRange("2027-01-15", "2027-01-14"));
		expect(error).toBeInstanceOf(BusinessRuleError);
		expect(error.code).toBe("END_BEFORE_START");
		expect(error.status).toBe(422);
	});
});

describe("Rule 2: no overlapping requests for the same user", () => {
	it("passes when nothing overlaps", () => {
		expect(() => assertNoOverlap([])).not.toThrow();
	});
	it("fails with the conflicting request in the details", () => {
		const error = caught(() => assertNoOverlap([{ id: "r1", startDate: "2027-01-10", endDate: "2027-01-12" }]));
		expect(error).toBeInstanceOf(ConflictError);
		expect(error.code).toBe("OVERLAPPING_REQUEST");
		expect(error.details).toEqual({ conflicts: [{ id: "r1", startDate: "2027-01-10", endDate: "2027-01-12" }] });
	});
});

describe("Rule 3: no requests in the past", () => {
	it("allows starting today", () => {
		expect(() => assertNotInPast("2027-01-11", "2027-01-11")).not.toThrow();
	});
	it("rejects starting yesterday", () => {
		expect(caught(() => assertNotInPast("2027-01-10", "2027-01-11")).code).toBe("START_IN_PAST");
	});
});

describe("Rule 4: only pending requests can be edited or cancelled", () => {
	it("allows pending", () => {
		expect(() => assertEditableByOwner(RequestStatus.PENDING)).not.toThrow();
	});
	it.each([RequestStatus.APPROVED, RequestStatus.REJECTED, RequestStatus.CANCELLED])("refuses %s", (status) => {
		const error = caught(() => assertEditableByOwner(status));
		expect(error.code).toBe("NOT_PENDING");
		expect(error.status).toBe(409);
	});
});

describe("Rule 5: a rejection needs a comment", () => {
	it.each([undefined, null, "", "   \n\t"])("refuses %j", (comment) => {
		expect(caught(() => assertRejectionComment(comment)).code).toBe("REJECTION_COMMENT_REQUIRED");
	});
	it("returns the trimmed comment", () => {
		expect(assertRejectionComment("  Busy week  ")).toBe("Busy week");
	});
});

describe("Rule 6: only validators approve or reject", () => {
	it("allows validators", () => {
		expect(() => assertCanReview(Role.VALIDATOR)).not.toThrow();
	});
	it("forbids requesters", () => {
		expect(caught(() => assertCanReview(Role.REQUESTER))).toBeInstanceOf(ForbiddenError);
	});
	it("reviews only pending requests", () => {
		expect(() => assertReviewable(RequestStatus.PENDING)).not.toThrow();
		expect(caught(() => assertReviewable(RequestStatus.APPROVED)).code).toBe("NOT_PENDING");
	});
});

describe("Feature: leave balance", () => {
	const base = { allowance: 10, startDate: "2027-01-11", endDate: "2027-01-15" }; // 5 working days

	it("passes when the request fits", () => {
		expect(() => assertWithinBalance({ ...base, usedByYear: new Map([[2027, 5]]) })).not.toThrow();
	});
	it("fails when it does not fit", () => {
		const error = caught(() => assertWithinBalance({ ...base, usedByYear: new Map([[2027, 6]]) }));
		expect(error.code).toBe("INSUFFICIENT_BALANCE");
		expect(error.details).toMatchObject({ year: 2027, requested: 5, remaining: 4 });
	});
	it("weekend days are free", () => {
		expect(() =>
			assertWithinBalance({
				allowance: 0,
				startDate: "2027-01-16",
				endDate: "2027-01-17",
				usedByYear: new Map(),
			}),
		).not.toThrow();
	});
	it("checks each year separately for a range crossing New Year", () => {
		// 5 days in 2027 (fits), 5 days in 2028 where 8 of 10 are already used (does not fit)
		const error = caught(() =>
			assertWithinBalance({
				allowance: 10,
				startDate: "2027-12-27",
				endDate: "2028-01-07",
				usedByYear: new Map([[2028, 8]]),
			}),
		);
		expect(error.details).toMatchObject({ year: 2028, remaining: 2 });
	});
});

describe("Calendar range", () => {
	it("accepts a month", () => {
		expect(() => assertCalendarRange("2027-01-01", "2027-01-31")).not.toThrow();
	});
	it("rejects more than 93 days", () => {
		expect(caught(() => assertCalendarRange("2027-01-01", "2027-06-01")).code).toBe("RANGE_TOO_LARGE");
	});
});
