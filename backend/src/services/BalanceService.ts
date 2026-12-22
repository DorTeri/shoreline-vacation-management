import { DataSource, EntityManager, In, LessThanOrEqual, MoreThanOrEqual, Not } from "typeorm";
import { UserEntity, VacationRequestEntity } from "../database/entities";
import { Clock, workingDaysByYear } from "../domain/dates";
import { BLOCKING_STATUSES, RequestStatus } from "../domain/enums";
import { NotFoundError } from "../domain/errors";
import { BalanceDto } from "../dto/balance.dto";

export interface UsageByYear {
	approved: Map<number, number>;
	pending: Map<number, number>;
	total: Map<number, number>;
}

/** Feature "leave balance": yearly allowance of working days, consumed by pending + approved requests. */
export class BalanceService {
	constructor(
		private readonly ds: DataSource,
		private readonly clock: Clock,
	) {}

	/** Working days used per year by the user's blocking requests touching [firstYear, lastYear]. */
	async usage(m: EntityManager, userId: string, firstYear: number, lastYear: number, excludeRequestId?: string): Promise<UsageByYear> {
		const requests = await m.getRepository(VacationRequestEntity).find({
			where: {
				userId,
				status: In([...BLOCKING_STATUSES]),
				startDate: LessThanOrEqual(`${lastYear}-12-31`),
				endDate: MoreThanOrEqual(`${firstYear}-01-01`),
				...(excludeRequestId ? { id: Not(excludeRequestId) } : {}),
			},
		});

		const usage: UsageByYear = { approved: new Map(), pending: new Map(), total: new Map() };
		for (const r of requests) {
			const bucket = r.status === RequestStatus.APPROVED ? usage.approved : usage.pending;
			for (const [year, days] of workingDaysByYear(r.startDate, r.endDate)) {
				bucket.set(year, (bucket.get(year) ?? 0) + days);
				usage.total.set(year, (usage.total.get(year) ?? 0) + days);
			}
		}
		return usage;
	}

	async getBalance(userId: string, year = Number(this.clock.today().slice(0, 4))): Promise<BalanceDto> {
		const user = await this.ds.getRepository(UserEntity).findOneBy({ id: userId });
		if (!user) throw new NotFoundError("User");
		const usage = await this.usage(this.ds.manager, userId, year, year);
		const approvedDays = usage.approved.get(year) ?? 0;
		const pendingDays = usage.pending.get(year) ?? 0;
		return {
			year,
			allowance: user.annualAllowance,
			approvedDays,
			pendingDays,
			remainingDays: Math.max(user.annualAllowance - approvedDays - pendingDays, 0),
		};
	}
}
