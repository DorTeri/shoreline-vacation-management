import { z } from "zod";
import { IsoDate } from "../domain/dates";
import { RequestStatus } from "../domain/enums";
import { PublicHoliday } from "../domain/holidays";
import { isoDateSchema } from "./validation";

export const calendarQuerySchema = z.object({ from: isoDateSchema, to: isoDateSchema });
export type CalendarQuery = z.output<typeof calendarQuerySchema>;

export interface CalendarEntryDto {
	id: string;
	userId: string;
	userName: string;
	startDate: IsoDate;
	endDate: IsoDate;
	days: number;
	/** Null when a year the vacation touches has no public holiday data yet. */
	workingDays: number | null;
	status: RequestStatus;
	/** Only for the owner and validators: a reason can be personal. */
	reason: string | null;
	isMine: boolean;
}

export interface CalendarResponseDto {
	from: IsoDate;
	to: IsoDate;
	entries: CalendarEntryDto[];
	/** Feature "public holidays": every holiday in the range, weekends included. */
	holidays: PublicHoliday[];
	/** Years of the range whose holidays have not been imported: the calendar cannot show them. */
	missingHolidayYears: number[];
}
