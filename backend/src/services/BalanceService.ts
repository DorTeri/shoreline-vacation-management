import { DataSource, EntityManager, Not } from "typeorm";
import { UserEntity, VacationRequestEntity } from "../database/entities";
import { blockingRequestsOverlapping } from "../database/queries";
import { Clock, yearsOf } from "../domain/dates";
import { RequestStatus } from "../domain/enums";
import { NotFoundError } from "../domain/errors";
import { BalanceDto } from "../dto/balance.dto";
import { HolidayService } from "./HolidayService";

export interface UsageByYear {
	approved: Map<number, number>;
	pending: Map<number, number>;
	total: Map<number, number>;
}

/**
 * Feature "leave balance": yearly allowance of working days, consumed by pending + approved requests.
 * Days are always derived from the dates and the current public holidays, never stored: a holiday
 * imported or corrected later updates every balance at once.
 */
export class BalanceService {
	constructor(
		private readonly ds: DataSource,
		private readonly clock: Clock,
		private readonly holidays: HolidayService,
	) {}

	/**
	 * Working days used per year by the user's blocking requests touching [firstYear, lastYear].
	 * Needs the public holidays of every year counted (503 HOLIDAYS_UNAVAILABLE otherwise).
	 */
	async usage(
		m: EntityManager,
		userId: string,
		firstYear: number,
		lastYear: number,
		excludeRequestId?: string,
	): Promise<UsageByYear> {
		const requests = await m.getRepository(VacationRequestEntity).find({
			where: {
				...blockingRequestsOverlapping(`${firstYear}-01-01`, `${lastYear}-12-31`),
				userId,
				...(excludeRequestId ? { id: Not(excludeRequestId) } : {}),
			},
		});

		const calendar = await this.holidays.calendarFor(requests, m);
		const usage: UsageByYear = { approved: new Map(), pending: new Map(), total: new Map() };
		for (const r of requests) {
			const bucket = r.status === RequestStatus.APPROVED ? usage.approved : usage.pending;
			// Only the years asked for: a request running into a later year needs no data for that year here.
			for (const year of yearsOf(r.startDate, r.endDate)) {
				if (year < firstYear || year > lastYear) continue;
				const days = calendar.workingDaysInYear(r.startDate, r.endDate, year);
				if (days === 0) continue;
				bucket.set(year, (bucket.get(year) ?? 0) + days);
				usage.total.set(year, (usage.total.get(year) ?? 0) + days);
			}
		}
		return usage;
	}

	async getBalance(userId: string, year = Number(this.clock.today().slice(0, 4))): Promise<BalanceDto> {
		const user = await this.ds.getRepository(UserEntity).findOneBy({ id: userId });
		if (!user) throw new NotFoundError("User");
		const requests = await this.ds.getRepository(VacationRequestEntity).find({
			where: { ...blockingRequestsOverlapping(`${year}-01-01`, `${year}-12-31`), userId },
		});
		const calendar = await this.holidays.calendar(`${year}-01-01`, `${year}-12-31`);
		const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, approvedDays: 0, pendingDays: 0 }));
		for (const r of requests) {
			const approved = r.status === RequestStatus.APPROVED;
			calendar.workingDaysByMonth(r.startDate, r.endDate, year).forEach((days, i) => {
				if (approved) months[i].approvedDays += days;
				else months[i].pendingDays += days;
			});
		}
		const approvedDays = months.reduce((sum, m) => sum + m.approvedDays, 0);
		const pendingDays = months.reduce((sum, m) => sum + m.pendingDays, 0);
		return {
			year,
			allowance: user.annualAllowance,
			approvedDays,
			pendingDays,
			remainingDays: Math.max(user.annualAllowance - approvedDays - pendingDays, 0),
			months,
		};
	}
}
