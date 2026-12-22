import { DataSource, In, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { VacationRequestEntity } from "../database/entities";
import { AuthUser } from "../domain/authUser";
import { calendarDays, IsoDate, workingDays } from "../domain/dates";
import { BLOCKING_STATUSES, Role } from "../domain/enums";
import { assertCalendarRange } from "../domain/vacationRules";
import { CalendarEntryDto, CalendarResponseDto } from "../dto/calendar.dto";

/** Team calendar: pending + approved vacations overlapping a date range (rejected/cancelled are hidden). */
export class CalendarService {
	constructor(private readonly ds: DataSource) {}

	async getRange(actor: AuthUser, from: IsoDate, to: IsoDate): Promise<CalendarResponseDto> {
		assertCalendarRange(from, to);
		const requests = await this.ds.getRepository(VacationRequestEntity).find({
			where: {
				status: In([...BLOCKING_STATUSES]),
				startDate: LessThanOrEqual(to),
				endDate: MoreThanOrEqual(from),
			},
			relations: { user: true },
			order: { startDate: "ASC" },
		});

		const entries: CalendarEntryDto[] = requests.map((r) => {
			const isMine = r.userId === actor.id;
			return {
				id: r.id,
				userId: r.userId,
				userName: r.user?.fullName ?? "Unknown",
				startDate: r.startDate,
				endDate: r.endDate,
				days: calendarDays(r.startDate, r.endDate),
				workingDays: workingDays(r.startDate, r.endDate),
				status: r.status,
				reason: isMine || actor.role === Role.VALIDATOR ? r.reason : null,
				isMine,
			};
		});
		return { from, to, entries };
	}
}
