import { Response } from "commoneventframework";
import { Container, getContainer } from "../container";
import { VacationRequestEntity } from "../database/entities";
import { toRequestsCsv } from "../dto/csv";
import { validate } from "../dto/validation";
import {
	ConflictDto,
	idParamSchema,
	ListRequestsQuery,
	listRequestsQuerySchema,
	MyRequestsQuery,
	myRequestsQuerySchema,
	PageDto,
	PreviewQuery,
	previewQuerySchema,
	RequestFilters,
	requestFiltersSchema,
	ReviewInput,
	reviewInputSchema,
	toConflictDto,
	toHistoryEntryDto,
	toVacationRequestDto,
	VacationDaysPreviewDto,
	VacationRequestDetailDto,
	VacationRequestDto,
	VacationRequestInput,
	vacationRequestInputSchema,
} from "../dto/vacationRequest.dto";
import { readJsonBody, readPathParams, readQuery, requireAuth } from "../http/requestParsing";
import { AppEvent, InputParser, RouteHandler } from "../http/types";

type WithId<T = object> = T & { id: string };

const parseId = (event: AppEvent) => validate(idParamSchema, readPathParams(event)).id;

/** Maps entities to DTOs with one public-holiday lookup for the whole list. */
async function toDtos(container: Container, rows: VacationRequestEntity[]): Promise<VacationRequestDto[]> {
	const holidays = await container.holidays.calendarFor(rows);
	return rows.map((r) => toVacationRequestDto(r, holidays));
}

async function toDto(container: Container, row: VacationRequestEntity): Promise<VacationRequestDto> {
	return (await toDtos(container, [row]))[0];
}

// ---------- Parsers (x-inputParser) ----------

export const parseCreate: InputParser<VacationRequestInput> = (event) =>
	validate(vacationRequestInputSchema, readJsonBody(event));

export const parseUpdate: InputParser<WithId<VacationRequestInput>> = (event) => ({
	id: parseId(event),
	...validate(vacationRequestInputSchema, readJsonBody(event)),
});

export const parseIdOnly: InputParser<WithId> = (event) => ({ id: parseId(event) });

export const parseReview: InputParser<WithId<ReviewInput>> = (event) => ({
	id: parseId(event),
	...validate(reviewInputSchema, readJsonBody(event)),
});

export const parseMyRequestsQuery: InputParser<MyRequestsQuery> = (event) =>
	validate(myRequestsQuerySchema, readQuery(event));

export const parseListQuery: InputParser<ListRequestsQuery> = (event) =>
	validate(listRequestsQuerySchema, readQuery(event));

export const parseExportQuery: InputParser<RequestFilters> = (event) =>
	validate(requestFiltersSchema, readQuery(event));

export const parsePreviewQuery: InputParser<PreviewQuery> = (event) => validate(previewQuerySchema, readQuery(event));

// ---------- Handlers (x-handler) ----------

// POST /requests
export const createRequest: RouteHandler<VacationRequestInput> = async (input, event) => {
	const container = await getContainer();
	const created = await container.requests.create(requireAuth(event), input);
	return new Response(201, await toDto(container, created));
};

// GET /requests/preview?startDate&endDate[&excludeId] (requester): the days a range would deduct
export const previewRequest: RouteHandler<PreviewQuery> = async (input, event): Promise<VacationDaysPreviewDto> => {
	const { requests } = await getContainer();
	return requests.preview(requireAuth(event), input);
};

// GET /requests/mine
export const listMyRequests: RouteHandler<MyRequestsQuery> = async (input, event): Promise<VacationRequestDto[]> => {
	const container = await getContainer();
	return toDtos(container, await container.requests.listMine(requireAuth(event), input));
};

// GET /requests (validator)
export const listRequests: RouteHandler<ListRequestsQuery> = async (
	input,
	event,
): Promise<PageDto<VacationRequestDto>> => {
	const container = await getContainer();
	const { items, total } = await container.requests.list(requireAuth(event), input);
	return {
		items: await toDtos(container, items),
		total,
		page: input.page,
		pageSize: input.pageSize,
		totalPages: Math.max(Math.ceil(total / input.pageSize), 1),
	};
};

// GET /requests/export (validator) -> text/csv
export const exportRequests: RouteHandler<RequestFilters> = async (input, event) => {
	const container = await getContainer();
	const csv = toRequestsCsv(
		await toDtos(container, await container.requests.listForExport(requireAuth(event), input)),
	);
	// The framework's Response adds the CORS headers; it always JSON-encodes, so the CSV text is set afterwards.
	const response = new Response(
		200,
		{},
		{
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": `attachment; filename="vacation-requests.csv"`,
			"Access-Control-Expose-Headers": "Content-Disposition",
		},
	);
	response.body = csv;
	return response;
};

// GET /requests/:id
export const getRequest: RouteHandler<WithId> = async ({ id }, event): Promise<VacationRequestDetailDto> => {
	const container = await getContainer();
	const { request, history } = await container.requests.getDetail(requireAuth(event), id);
	const holidays = await container.holidays.calendarFor([request]);
	return {
		...toVacationRequestDto(request, holidays),
		history: history.map(toHistoryEntryDto),
		holidays: holidays.weekdayHolidaysBetween(request.startDate, request.endDate),
	};
};

// PUT /requests/:id
export const updateRequest: RouteHandler<WithId<VacationRequestInput>> = async ({ id, ...input }, event) => {
	const container = await getContainer();
	return toDto(container, await container.requests.update(requireAuth(event), id, input));
};

// POST /requests/:id/cancel
export const cancelRequest: RouteHandler<WithId> = async ({ id }, event) => {
	const container = await getContainer();
	return toDto(container, await container.requests.cancel(requireAuth(event), id));
};

// POST /requests/:id/approve
export const approveRequest: RouteHandler<WithId<ReviewInput>> = async ({ id, comment }, event) => {
	const container = await getContainer();
	return toDto(container, await container.requests.approve(requireAuth(event), id, comment));
};

// POST /requests/:id/reject
export const rejectRequest: RouteHandler<WithId<ReviewInput>> = async ({ id, comment }, event) => {
	const container = await getContainer();
	return toDto(container, await container.requests.reject(requireAuth(event), id, comment));
};

// GET /requests/:id/conflicts (validator)
export const listConflicts: RouteHandler<WithId> = async ({ id }, event): Promise<ConflictDto[]> => {
	const { requests } = await getContainer();
	return (await requests.findConflicts(requireAuth(event), id)).map(toConflictDto);
};
