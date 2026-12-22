import { getContainer } from "../container";
import { CalendarQuery, calendarQuerySchema, CalendarResponseDto } from "../dto/calendar.dto";
import { validate } from "../dto/validation";
import { readQuery, requireAuth } from "../http/requestParsing";
import { InputParser, RouteHandler } from "../http/types";

// GET /calendar?from=YYYY-MM-DD&to=YYYY-MM-DD
export const parseCalendarQuery: InputParser<CalendarQuery> = (event) =>
	validate(calendarQuerySchema, readQuery(event));

export const getCalendar: RouteHandler<CalendarQuery> = async ({ from, to }, event): Promise<CalendarResponseDto> => {
	const { calendar } = await getContainer();
	return calendar.getRange(requireAuth(event), from, to);
};
