/**
 * Every failure the API can report on purpose. The HTTP layer maps these to
 * `{ error: { code, message, details } }` with the matching status, so services never touch HTTP.
 */
export type ErrorCode =
	| "VALIDATION_FAILED"
	| "UNAUTHENTICATED"
	| "INVALID_CREDENTIALS"
	| "FORBIDDEN"
	| "NOT_FOUND"
	| "END_BEFORE_START"
	| "START_IN_PAST"
	| "OVERLAPPING_REQUEST"
	| "NOT_PENDING"
	| "REJECTION_COMMENT_REQUIRED"
	| "INSUFFICIENT_BALANCE"
	| "RANGE_TOO_LARGE";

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
		super("VALIDATION_FAILED", message, details);
	}
}

/** 401: no identity, or a bad one. */
export class AuthenticationError extends DomainError {
	readonly status = 401;
	constructor(code: "UNAUTHENTICATED" | "INVALID_CREDENTIALS" = "UNAUTHENTICATED", message = "Authentication required.") {
		super(code, message);
	}
}

/** 403: identity known, action not allowed for its role. */
export class ForbiddenError extends DomainError {
	readonly status = 403;
	constructor(message = "You are not allowed to perform this action.") {
		super("FORBIDDEN", message);
	}
}

/** 404: also used when a resource exists but belongs to someone else (no existence leak). */
export class NotFoundError extends DomainError {
	readonly status = 404;
	constructor(what = "Resource") {
		super("NOT_FOUND", `${what} not found.`);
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
