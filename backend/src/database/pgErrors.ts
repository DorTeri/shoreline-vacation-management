import { DatabaseError } from "pg";
import { QueryFailedError } from "typeorm";
import { BusinessRuleError, ConflictError, DomainError, ErrorCode } from "../domain/errors";

/** Constraints that back up business rules (names as created by the migrations). */
export const RuleConstraint = {
	NO_OVERLAP: "excl_vacation_no_overlap",
	VALID_DATES: "chk_vacation_dates",
	REJECTION_COMMENT: "chk_rejection_comment",
	UNIQUE_EMAIL: "uq_users_email_lower",
} as const;

const PgCode = { DEADLOCK: "40P01", SERIALIZATION_FAILURE: "40001" } as const;

/**
 * Database constraints back up the business rules. When one fires (typically a race that passed
 * the service checks), translate it into the same error the service would have raised.
 */
export function translateDatabaseError(error: unknown): DomainError | undefined {
	if (!(error instanceof QueryFailedError) || !(error.driverError instanceof DatabaseError)) return undefined;
	// Last resort only: the locks are ordered so the known flows do not deadlock (see lockUser). If PostgreSQL
	// still aborts a transaction to break a deadlock or a serialization failure, nothing was written: say so.
	if (error.driverError.code === PgCode.DEADLOCK || error.driverError.code === PgCode.SERIALIZATION_FAILURE) {
		return new ConflictError(
			ErrorCode.CONCURRENT_UPDATE,
			"Someone changed this at the same moment. Please try again.",
		);
	}
	switch (error.driverError.constraint) {
		case RuleConstraint.NO_OVERLAP:
			return new ConflictError(ErrorCode.OVERLAPPING_REQUEST, "These dates overlap another of your requests.");
		case RuleConstraint.VALID_DATES:
			return new BusinessRuleError(
				ErrorCode.END_BEFORE_START,
				"The end date must be on or after the start date.",
			);
		case RuleConstraint.REJECTION_COMMENT:
			return new BusinessRuleError(
				ErrorCode.REJECTION_COMMENT_REQUIRED,
				"A comment is required to reject a request.",
			);
		case RuleConstraint.UNIQUE_EMAIL:
			return new ConflictError(ErrorCode.EMAIL_TAKEN, "Another account already uses this email.");
		default:
			return undefined;
	}
}
