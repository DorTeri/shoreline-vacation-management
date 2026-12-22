import { z } from "zod";

export const balanceQuerySchema = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() });
export type BalanceQuery = z.output<typeof balanceQuerySchema>;

export interface BalanceDto {
	year: number;
	allowance: number;
	approvedDays: number;
	pendingDays: number;
	remainingDays: number;
}
