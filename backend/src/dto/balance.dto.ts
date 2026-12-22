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
}
