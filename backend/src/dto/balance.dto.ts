import { z } from "zod";
import { yearSchema } from "./validation";

export const balanceQuerySchema = z.object({ year: yearSchema.optional() });
export type BalanceQuery = z.output<typeof balanceQuerySchema>;

export interface BalanceDto {
	year: number;
	allowance: number;
	approvedDays: number;
	pendingDays: number;
	remainingDays: number;
	/** The same days per month (index 0 = January), for the chart on "My requests". */
	months: Array<{ month: number; approvedDays: number; pendingDays: number }>;
}
