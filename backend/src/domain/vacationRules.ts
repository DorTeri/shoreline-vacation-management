import { calendarDays, IsoDate } from "./dates";
import { RequestStatus, Role } from "./enums";
import { BusinessRuleError, ConflictError, ErrorCode, ForbiddenError } from "./errors";

/**
 * The business rules, as pure functions. Services gather the facts (today, existing requests,
 * balance) and call these; tests can exercise every rule without a database.
 */

/** Rule 1: end date on or after start date (a one-day vacation is allowed). */
export function assertValidRange(startDate: IsoDate, endDate: IsoDate): void {
	if (endDate < startDate) {
		throw new BusinessRuleError(ErrorCode.END_BEFORE_START, "The end date must be on or after the start date.");
	}
}

/** Rule 3: no requests in the past. Starting today is allowed. */
export function assertNotInPast(startDate: IsoDate, today: IsoDate): void {
	if (startDate < today) {
		throw new BusinessRuleError(ErrorCode.START_IN_PAST, "A vacation cannot start in the past.", { today });
	}
}

export interface DateRange {
	id?: string;
	startDate: IsoDate;
	endDate: IsoDate;
}

/** Rule 2: no overlapping requests for the same user. `existing` = that user's blocking requests that overlap. */
export function assertNoOverlap(existing: DateRange[]): void {
	if (existing.length > 0) {
		const first = existing[0];
		throw new ConflictError(
			ErrorCode.OVERLAPPING_REQUEST,
			`These dates overlap your request from ${first.startDate} to ${first.endDate}.`,
			{ conflicts: existing.map(({ id, startDate, endDate }) => ({ id, startDate, endDate })) },
		);
	}
}

/** Rule 4: only pending requests can be edited or cancelled by their owner. */
export function assertEditableByOwner(status: RequestStatus): void {
	if (status !== RequestStatus.PENDING) {
		throw new ConflictError(
			ErrorCode.NOT_PENDING,
			`Only pending requests can be changed; this one is ${status.toLowerCase()}.`,
		);
	}
}

/**
 * A pending request whose first day has passed can no longer be edited (rule 3 would refuse its dates
 * anyway). The owner can still cancel it, and a validator can still approve or reject it.
 */
export function assertNotStarted(startDate: IsoDate, today: IsoDate): void {
	if (startDate < today) {
		throw new BusinessRuleError(
			ErrorCode.START_IN_PAST,
			"This vacation has already started, so it can no longer be edited. You can still cancel it.",
			{ today },
		);
	}
}

/** A request can be reviewed only once, while pending. */
export function assertReviewable(status: RequestStatus): void {
	if (status !== RequestStatus.PENDING) {
		throw new ConflictError(ErrorCode.NOT_PENDING, `This request has already been ${status.toLowerCase()}.`);
	}
}

/** Rule 5: a rejection needs a comment. Returns the trimmed comment. */
export function assertRejectionComment(comment: string | null | undefined): string {
	const trimmed = comment?.trim();
	if (!trimmed) {
		throw new BusinessRuleError(ErrorCode.REJECTION_COMMENT_REQUIRED, "A comment is required to reject a request.");
	}
	return trimmed;
}

/** Rule 6: only validators approve or reject. */
export function assertCanReview(role: Role): void {
	assertRole(role, Role.VALIDATOR, "Only validators can approve or reject requests.");
}

/** Requesters own vacation requests: only they submit, edit or cancel them (validators review). */
export function assertCanSubmit(role: Role): void {
	assertRole(role, Role.REQUESTER, "Only requesters can submit, edit or cancel vacation requests.");
}

/** Feature "employee management": validators manage requester accounts. */
export function assertCanManageEmployees(role: Role): void {
	assertRole(role, Role.VALIDATOR, "Only validators can manage employees.");
}

/** Employee management only touches requester accounts; validator accounts are out of its reach. */
export function assertManageableEmployee(targetRole: Role): void {
	if (targetRole !== Role.REQUESTER) {
		throw new ForbiddenError("Validator accounts cannot be changed from employee management.");
	}
}

/**
 * An allowance applies to every year, so it must cover the working days already reserved
 * (pending + approved) in each year it is checked against: the current year and later ones.
 */
export function assertAllowanceCoversReserved(allowance: number, reservedByYear: Map<number, number>): void {
	for (const [year, reserved] of [...reservedByYear].sort(([a], [b]) => a - b)) {
		if (reserved > allowance) {
			throw new BusinessRuleError(
				ErrorCode.ALLOWANCE_BELOW_RESERVED,
				`The allowance cannot be lower than the ${reserved} working day(s) already reserved in ${year} (pending and approved requests).`,
				{ year, reservedDays: reserved, allowance },
			);
		}
	}
}

/** Deactivation never cancels or rejects anything: pending requests must be resolved first. */
export function assertNoPendingRequests(pendingCount: number): void {
	if (pendingCount > 0) {
		throw new ConflictError(
			ErrorCode.PENDING_REQUESTS_EXIST,
			`This employee has ${pendingCount} pending request(s). Approve or reject them before deactivating the account.`,
			{ pendingCount },
		);
	}
}

/** The team-wide views (all requests, export, conflicts, user list) are for validators. */
export function assertCanSeeTeamRequests(role: Role): void {
	assertRole(role, Role.VALIDATOR, "Only validators can see the whole team's requests.");
}

/**
 * Routes already declare their roles in root.yaml (`x-auth`); services check again so a use case is
 * safe whoever calls it (another route, a script, a test).
 */
function assertRole(actual: Role, required: Role, message: string): void {
	if (actual !== required) throw new ForbiddenError(message);
}

/** Feature "leave balance": the request must fit in the yearly allowance of working days. */
export function assertWithinBalance(input: {
	allowance: number;
	/** Chargeable days of the new request per year (weekends and public holidays already left out). */
	requestedByYear: Map<number, number>;
	/** Working days already taken by the user's other pending/approved requests, per year. */
	usedByYear: Map<number, number>;
}): void {
	for (const [year, requested] of input.requestedByYear) {
		const used = input.usedByYear.get(year) ?? 0;
		const remaining = Math.max(input.allowance - used, 0);
		if (requested > remaining) {
			throw new BusinessRuleError(
				ErrorCode.INSUFFICIENT_BALANCE,
				`This request needs ${requested} working day(s) in ${year}, but only ${remaining} remain.`,
				{ year, requested, remaining, allowance: input.allowance },
			);
		}
	}
}

/** Rules checked on every create and edit, in a fixed order so the first broken rule is reported. */
export function assertValidNewDates(startDate: IsoDate, endDate: IsoDate, today: IsoDate): void {
	assertValidRange(startDate, endDate);
	assertNotInPast(startDate, today);
}

export const MAX_CALENDAR_RANGE_DAYS = 93;

export function assertCalendarRange(from: IsoDate, to: IsoDate): void {
	assertValidRange(from, to);
	if (calendarDays(from, to) > MAX_CALENDAR_RANGE_DAYS) {
		throw new BusinessRuleError(
			ErrorCode.RANGE_TOO_LARGE,
			`The calendar range cannot exceed ${MAX_CALENDAR_RANGE_DAYS} days.`,
		);
	}
}
