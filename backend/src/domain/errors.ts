/**
 * Every failure the API can report on purpose. The HTTP layer maps these to
 * `{ error: { code, message, details } }` with the matching status, so services never touch HTTP.
 */
export const ErrorCode = {
	VALIDATION_FAILED: "VALIDATION_FAILED",
	UNAUTHENTICATED: "UNAUTHENTICATED",
	INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
	ACCOUNT_INACTIVE: "ACCOUNT_INACTIVE",
	FORBIDDEN: "FORBIDDEN",
	NOT_FOUND: "NOT_FOUND",
	END_BEFORE_START: "END_BEFORE_START",
	START_IN_PAST: "START_IN_PAST",
	OVERLAPPING_REQUEST: "OVERLAPPING_REQUEST",
	NOT_PENDING: "NOT_PENDING",
	REJECTION_COMMENT_REQUIRED: "REJECTION_COMMENT_REQUIRED",
	INSUFFICIENT_BALANCE: "INSUFFICIENT_BALANCE",
	RANGE_TOO_LARGE: "RANGE_TOO_LARGE",
	EXPORT_TOO_LARGE: "EXPORT_TOO_LARGE",
	EMAIL_TAKEN: "EMAIL_TAKEN",
	ALLOWANCE_BELOW_RESERVED: "ALLOWANCE_BELOW_RESERVED",
	PENDING_REQUESTS_EXIST: "PENDING_REQUESTS_EXIST",
	HOLIDAYS_UNAVAILABLE: "HOLIDAYS_UNAVAILABLE",
	CONCURRENT_UPDATE: "CONCURRENT_UPDATE",
	INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export abstract class DomainError extends Error {
	abstract readonly status: number;

	constructor(
		readonly code: ErrorCode,
		message: string,
		readonly details?: unknown,
	) {
		super(message);
		this.name = new.target.name;
	}
}

/** 400: the input does not have the expected shape. */
export class ValidationError extends DomainError {
	readonly status = 400;
	constructor(message = "The request is invalid.", details?: unknown) {
		super(ErrorCode.VALIDATION_FAILED, message, details);
	}
}

/** 401: no identity, or a bad one. */
export class AuthenticationError extends DomainError {
	readonly status = 401;
	constructor(
		code:
			| typeof ErrorCode.UNAUTHENTICATED
			| typeof ErrorCode.INVALID_CREDENTIALS
			| typeof ErrorCode.ACCOUNT_INACTIVE = ErrorCode.UNAUTHENTICATED,
		message = "Authentication required.",
	) {
		super(code, message);
	}
}

/** 403: identity known, action not allowed for its role. */
export class ForbiddenError extends DomainError {
	readonly status = 403;
	constructor(message = "You are not allowed to perform this action.") {
		super(ErrorCode.FORBIDDEN, message);
	}
}

/** 404: also used when a resource exists but belongs to someone else (no existence leak). */
export class NotFoundError extends DomainError {
	readonly status = 404;
	constructor(what = "Resource") {
		super(ErrorCode.NOT_FOUND, `${what} not found.`);
	}
}

/** 409: the request conflicts with the current state (overlap, already reviewed, ...). */
export class ConflictError extends DomainError {
	readonly status = 409;
}

/** 422: well-formed input that breaks a business rule. */
export class BusinessRuleError extends DomainError {
	readonly status = 422;
}

/**
 * 503: a calculation needs the public holidays of a year that has not been synchronized. The app never
 * guesses "no holidays" for such a year: it says so, and the request can be retried once they are imported.
 */
export class HolidaysUnavailableError extends DomainError {
	readonly status = 503;
	constructor(readonly years: number[]) {
		super(
			ErrorCode.HOLIDAYS_UNAVAILABLE,
			`Public holidays for ${years.join(", ")} have not been imported yet, so vacation days cannot be counted. ` +
				"An administrator can import them with the holiday sync.",
			{ years },
		);
	}
}
