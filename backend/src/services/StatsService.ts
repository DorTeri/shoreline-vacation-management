import { DataSource } from "typeorm";
import { UserEntity, VacationRequestEntity } from "../database/entities";
import { blockingRequestsOverlapping } from "../database/queries";
import { Clock } from "../domain/dates";
import { RequestStatus, Role } from "../domain/enums";
import { assertCanSeeTeamRequests } from "../domain/vacationRules";
import { AuthUser } from "../domain/authUser";
import { OverviewDto } from "../dto/stats.dto";
import { HolidayService } from "./HolidayService";

/** Feature "validator overview": team-wide numbers for one year, read-only. */
export class StatsService {
	constructor(
		private readonly ds: DataSource,
		private readonly clock: Clock,
		private readonly holidays: HolidayService,
	) {}

	async overview(actor: AuthUser, year?: number): Promise<OverviewDto> {
		assertCanSeeTeamRequests(actor.role);
		const today = this.clock.today();
		const forYear = year ?? Number(today.slice(0, 4));
		const requests = this.ds.getRepository(VacationRequestEntity);

		const [pendingCount, oldestPending, inYear, onToday, requesters] = await Promise.all([
			requests.countBy({ status: RequestStatus.PENDING }),
			requests.findOne({ where: { status: RequestStatus.PENDING }, order: { createdAt: "ASC", id: "ASC" } }),
			requests.find({ where: blockingRequestsOverlapping(`${forYear}-01-01`, `${forYear}-12-31`) }),
			requests.find({
				where: { ...blockingRequestsOverlapping(today, today), status: RequestStatus.APPROVED },
				relations: { user: true },
				order: { endDate: "ASC" },
			}),
			this.ds.getRepository(UserEntity).find({
				where: { role: Role.REQUESTER, isActive: true },
				order: { fullName: "ASC" },
			}),
		]);

		// Needs that year's public holidays (503 HOLIDAYS_UNAVAILABLE otherwise); other years are not counted.
		const calendar = await this.holidays.calendar(`${forYear}-01-01`, `${forYear}-12-31`);
		const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, approvedDays: 0, pendingDays: 0 }));
		const usage = new Map<string, { approved: number; pending: number }>();
		for (const r of inYear) {
			const approved = r.status === RequestStatus.APPROVED;
			calendar.workingDaysByMonth(r.startDate, r.endDate, forYear).forEach((days, i) => {
				if (approved) months[i].approvedDays += days;
				else months[i].pendingDays += days;
			});
			// Same rule as the balance: the working days of the request that fall in this year.
			const days = calendar.workingDaysInYear(r.startDate, r.endDate, forYear);
			const person = usage.get(r.userId) ?? { approved: 0, pending: 0 };
			if (approved) person.approved += days;
			else person.pending += days;
			usage.set(r.userId, person);
		}

		return {
			year: forYear,
			today,
			pendingCount,
			oldestPendingSubmittedAt: oldestPending?.createdAt.toISOString() ?? null,
			offToday: onToday.map((r) => ({
				userId: r.userId,
				userName: r.user?.fullName ?? "Unknown",
				endDate: r.endDate,
			})),
			months,
			people: requesters.map((u) => {
				const used = usage.get(u.id) ?? { approved: 0, pending: 0 };
				return {
					userId: u.id,
					fullName: u.fullName,
					allowance: u.annualAllowance,
					approvedDays: used.approved,
					pendingDays: used.pending,
					remainingDays: Math.max(u.annualAllowance - used.approved - used.pending, 0),
				};
			}),
		};
	}
}
