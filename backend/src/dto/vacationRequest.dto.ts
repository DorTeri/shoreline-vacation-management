import { z } from "zod";
import { RequestHistoryEntity, UserEntity, VacationRequestEntity } from "../database/entities";
import { calendarDays, IsoDate } from "../domain/dates";
import { HistoryAction, REQUEST_STATUSES, RequestStatus } from "../domain/enums";
import { HolidayCalendar, PublicHoliday } from "../domain/holidays";
import { isoDateSchema, optionalTextSchema, uuidSchema } from "./validation";
import { MAX_TEXT_LENGTH } from "../domain/limits";

// ---------- Request DTOs (input) ----------

/**
 * Create and edit share one shape. Date *rules* (order, past, overlap) live in the domain, not here.
 * Request bodies are strict: an unknown field (e.g. `status`) is a 400, not silently ignored.
 */
export const vacationRequestInputSchema = z.strictObject({
	startDate: isoDateSchema,
	endDate: isoDateSchema,
	reason: optionalTextSchema(MAX_TEXT_LENGTH.reason),
});
export type VacationRequestInput = z.output<typeof vacationRequestInputSchema>;

/** The comment is optional here on purpose: "required to reject" is business rule 5, enforced by the domain. */
export const reviewInputSchema = z.strictObject({ comment: optionalTextSchema(MAX_TEXT_LENGTH.reviewComment) });
export type ReviewInput = z.output<typeof reviewInputSchema>;

export const idParamSchema = z.object({ id: uuidSchema });

export const myRequestsQuerySchema = z.object({ status: z.enum(REQUEST_STATUSES).optional() });
export type MyRequestsQuery = z.output<typeof myRequestsQuerySchema>;

export const requestFiltersSchema = z.object({
	status: z.enum(REQUEST_STATUSES).optional(),
	userId: uuidSchema.optional(),
});
export type RequestFilters = z.output<typeof requestFiltersSchema>;

/** Columns the review list can be sorted by. A fixed list: the value picks an ORDER BY, never SQL text. */
export const REQUEST_SORT_FIELDS = ["createdAt", "startDate", "employee", "status"] as const;
export type RequestSortField = (typeof REQUEST_SORT_FIELDS)[number];
export const SORT_ORDERS = ["asc", "desc"] as const;

/** Feature "public holidays": what a date range would cost, before submitting it. */
export const previewQuerySchema = z.object({
	startDate: isoDateSchema,
	endDate: isoDateSchema,
	/** When editing: leave this request out of the days already used. */
	excludeId: uuidSchema.optional(),
});
export type PreviewQuery = z.output<typeof previewQuerySchema>;

export const listRequestsQuerySchema = requestFiltersSchema.extend({
	page: z.coerce.number().int().min(1).default(1),
	pageSize: z.coerce.number().int().min(1).max(100).default(10),
	/** Default: most recently submitted first, as before sorting existed. */
	sort: z.enum(REQUEST_SORT_FIELDS).default("createdAt"),
	order: z.enum(SORT_ORDERS).default("desc"),
});
export type ListRequestsQuery = z.output<typeof listRequestsQuerySchema>;

// ---------- Response DTOs (output) ----------

export interface UserRefDto {
	id: string;
	fullName: string;
	email: string;
}

export interface VacationRequestDto {
	id: string;
	user: UserRefDto | null;
	startDate: IsoDate;
	endDate: IsoDate;
	days: number;
	/** Days deducted from the allowance; null when a year it touches has no public holiday data yet. */
	workingDays: number | null;
	reason: string | null;
	status: RequestStatus;
	reviewer: UserRefDto | null;
	reviewComment: string | null;
	reviewedAt: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface HistoryEntryDto {
	id: string;
	action: HistoryAction;
	fromStatus: RequestStatus | null;
	toStatus: RequestStatus;
	comment: string | null;
	actor: UserRefDto | null;
	createdAt: string;
}

export interface VacationRequestDetailDto extends VacationRequestDto {
	history: HistoryEntryDto[];
	/** Public holidays on weekdays inside the request: days it does not deduct. */
	holidays: PublicHoliday[];
}

export interface VacationDaysPreviewDto {
	startDate: IsoDate;
	endDate: IsoDate;
	calendarDays: number;
	weekendDays: number;
	/** Public holidays on weekdays inside the range (a holiday on a weekend is already a weekend day). */
	holidays: PublicHoliday[];
	deductedDays: number;
	/** Per year the range touches (a vacation over New Year uses both years' allowances). */
	years: Array<{ year: number; allowance: number; usedDays: number; deductedDays: number; remainingAfter: number }>;
}

export interface PageDto<T> {
	items: T[];
	total: number;
	page: number;
	pageSize: number;
	totalPages: number;
}

export interface ConflictDto {
	id: string;
	user: UserRefDto | null;
	startDate: IsoDate;
	endDate: IsoDate;
	status: RequestStatus;
}

const toUserRef = (u?: UserEntity | null): UserRefDto | null =>
	u ? { id: u.id, fullName: u.fullName, email: u.email } : null;

/** `holidays` must cover the request's years (see HolidayService.calendarFor). */
export const toVacationRequestDto = (r: VacationRequestEntity, holidays: HolidayCalendar): VacationRequestDto => ({
	id: r.id,
	user: toUserRef(r.user),
	startDate: r.startDate,
	endDate: r.endDate,
	days: calendarDays(r.startDate, r.endDate),
	workingDays: holidays.workingDaysOrNull(r.startDate, r.endDate),
	reason: r.reason,
	status: r.status,
	reviewer: toUserRef(r.reviewer),
	reviewComment: r.reviewComment,
	reviewedAt: r.reviewedAt?.toISOString() ?? null,
	createdAt: r.createdAt.toISOString(),
	updatedAt: r.updatedAt.toISOString(),
});

export const toHistoryEntryDto = (h: RequestHistoryEntity): HistoryEntryDto => ({
	id: h.id,
	action: h.action,
	fromStatus: h.fromStatus,
	toStatus: h.toStatus,
	comment: h.comment,
	actor: toUserRef(h.actor),
	createdAt: h.createdAt.toISOString(),
});

export const toConflictDto = (r: VacationRequestEntity): ConflictDto => ({
	id: r.id,
	user: toUserRef(r.user),
	startDate: r.startDate,
	endDate: r.endDate,
	status: r.status,
});
