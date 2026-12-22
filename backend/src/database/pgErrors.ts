import { QueryFailedError } from "typeorm";
import { BusinessRuleError, ConflictError, DomainError } from "../domain/errors";

/**
 * Database constraints back up the business rules. When one fires (typically a race that passed
 * the service checks), translate it into the same error the service would have raised.
 */
export function translateDatabaseError(error: unknown): DomainError | undefined {
	if (!(error instanceof QueryFailedError)) return undefined;
	const driverError = (error as QueryFailedError & { driverError?: { code?: string; constraint?: string } }).driverError;
	switch (driverError?.constraint) {
		case "excl_vacation_no_overlap":
			return new ConflictError("OVERLAPPING_REQUEST", "These dates overlap another of your requests.");
		case "chk_vacation_dates":
			return new BusinessRuleError("END_BEFORE_START", "The end date must be on or after the start date.");
		case "chk_rejection_comment":
			return new BusinessRuleError("REJECTION_COMMENT_REQUIRED", "A comment is required to reject a request.");
		default:
			return undefined;
	}
}
