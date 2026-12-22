import { z } from "zod";
import { IsoDate } from "../domain/dates";
import { yearSchema } from "./validation";

export const overviewQuerySchema = z.object({ year: yearSchema.optional() });
export type OverviewQuery = z.output<typeof overviewQuerySchema>;

/** Working days of pending and approved requests in one month (1 = January). */
export interface MonthUsageDto {
	month: number;
	approvedDays: number;
	pendingDays: number;
}

/** One active requester's allowance for the year, as the balance page computes it. */
export interface PersonUsageDto {
	userId: string;
	fullName: string;
	allowance: number;
	approvedDays: number;
	pendingDays: number;
	remainingDays: number;
}

export interface OffTodayDto {
	userId: string;
	userName: string;
	endDate: IsoDate;
}

/** Feature "validator overview": the numbers behind the dashboard, in one call. */
export interface OverviewDto {
	year: number;
	today: IsoDate;
	/** Every pending request, whatever its dates: the size of the review queue. */
	pendingCount: number;
	oldestPendingSubmittedAt: string | null;
	/** People on an approved vacation today. */
	offToday: OffTodayDto[];
	months: MonthUsageDto[];
	people: PersonUsageDto[];
}
