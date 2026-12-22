import { DataSource } from "typeorm";
import { VacationRequestEntity } from "../database/entities";
import { blockingRequestsOverlapping } from "../database/queries";
import { AuthUser } from "../domain/authUser";
import { calendarDays, IsoDate } from "../domain/dates";
import { Role } from "../domain/enums";
import { assertCalendarRange } from "../domain/vacationRules";
import { CalendarEntryDto, CalendarResponseDto } from "../dto/calendar.dto";
import { HolidayService } from "./HolidayService";

/**
 * Team calendar: pending + approved vacations overlapping a date range (rejected/cancelled are hidden),
 * and the public holidays of the range.
 */
export class CalendarService {
	constructor(
		private readonly ds: DataSource,
		private readonly holidays: HolidayService,
	) {}

	async getRange(actor: AuthUser, from: IsoDate, to: IsoDate): Promise<CalendarResponseDto> {
		assertCalendarRange(from, to);
		const requests = await this.ds.getRepository(VacationRequestEntity).find({
			where: blockingRequestsOverlapping(from, to),
			relations: { user: true },
			order: { startDate: "ASC" },
		});

		// One calendar for the shown range and every request in it (requests can start before or end after it).
		const holidays = await this.holidays.calendarFor([{ startDate: from, endDate: to }, ...requests]);
		const entries: CalendarEntryDto[] = requests.map((r) => {
			const isMine = r.userId === actor.id;
			return {
				id: r.id,
				userId: r.userId,
				userName: r.user?.fullName ?? "Unknown",
				startDate: r.startDate,
				endDate: r.endDate,
				days: calendarDays(r.startDate, r.endDate),
				workingDays: holidays.workingDaysOrNull(r.startDate, r.endDate),
				status: r.status,
				reason: isMine || actor.role === Role.VALIDATOR ? r.reason : null,
				isMine,
			};
		});
		return {
			from,
			to,
			entries,
			holidays: holidays.holidaysBetween(from, to),
			missingHolidayYears: holidays.missingYears(from, to),
		};
	}
}
