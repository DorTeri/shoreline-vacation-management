import { z } from "zod";
import { IsoDate } from "../domain/dates";
import { RequestStatus } from "../domain/enums";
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
	workingDays: number;
	status: RequestStatus;
	/** Only for the owner and validators: a reason can be personal. */
	reason: string | null;
	isMine: boolean;
}

export interface CalendarResponseDto {
	from: IsoDate;
	to: IsoDate;
	entries: CalendarEntryDto[];
}
