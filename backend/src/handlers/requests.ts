import { Response } from "commoneventframework";
import { getContainer } from "../container";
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
	RequestFilters,
	requestFiltersSchema,
	ReviewInput,
	reviewInputSchema,
	toConflictDto,
	toHistoryEntryDto,
	toVacationRequestDto,
	VacationRequestDetailDto,
	VacationRequestDto,
	VacationRequestInput,
	vacationRequestInputSchema,
} from "../dto/vacationRequest.dto";
import { readJsonBody, readPathParams, readQuery, requireAuth } from "../http/requestParsing";
import { AppEvent, InputParser, RouteHandler } from "../http/types";

type WithId<T = object> = T & { id: string };

const parseId = (event: AppEvent) => validate(idParamSchema, readPathParams(event)).id;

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

// ---------- Handlers (x-handler) ----------

// POST /requests
export const createRequest: RouteHandler<VacationRequestInput> = async (input, event) => {
	const { requests } = await getContainer();
	const created = await requests.create(requireAuth(event), input);
	return new Response(201, toVacationRequestDto(created));
};

// GET /requests/mine
export const listMyRequests: RouteHandler<MyRequestsQuery> = async (input, event): Promise<VacationRequestDto[]> => {
	const { requests } = await getContainer();
	return (await requests.listMine(requireAuth(event), input)).map(toVacationRequestDto);
};

// GET /requests (validator)
export const listRequests: RouteHandler<ListRequestsQuery> = async (
	input,
	event,
): Promise<PageDto<VacationRequestDto>> => {
	const { requests } = await getContainer();
	const { items, total } = await requests.list(requireAuth(event), input);
	return {
		items: items.map(toVacationRequestDto),
		total,
		page: input.page,
		pageSize: input.pageSize,
		totalPages: Math.max(Math.ceil(total / input.pageSize), 1),
	};
};

// GET /requests/export (validator) -> text/csv
export const exportRequests: RouteHandler<RequestFilters> = async (input, event) => {
	const { requests } = await getContainer();
	const csv = toRequestsCsv((await requests.listForExport(requireAuth(event), input)).map(toVacationRequestDto));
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
	const { requests } = await getContainer();
	const { request, history } = await requests.getDetail(requireAuth(event), id);
	return { ...toVacationRequestDto(request), history: history.map(toHistoryEntryDto) };
};

// PUT /requests/:id
export const updateRequest: RouteHandler<WithId<VacationRequestInput>> = async ({ id, ...input }, event) => {
	const { requests } = await getContainer();
	return toVacationRequestDto(await requests.update(requireAuth(event), id, input));
};

// POST /requests/:id/cancel
export const cancelRequest: RouteHandler<WithId> = async ({ id }, event) => {
	const { requests } = await getContainer();
	return toVacationRequestDto(await requests.cancel(requireAuth(event), id));
};

// POST /requests/:id/approve
export const approveRequest: RouteHandler<WithId<ReviewInput>> = async ({ id, comment }, event) => {
	const { requests } = await getContainer();
	return toVacationRequestDto(await requests.approve(requireAuth(event), id, comment));
};

// POST /requests/:id/reject
export const rejectRequest: RouteHandler<WithId<ReviewInput>> = async ({ id, comment }, event) => {
	const { requests } = await getContainer();
	return toVacationRequestDto(await requests.reject(requireAuth(event), id, comment));
};

// GET /requests/:id/conflicts (validator)
export const listConflicts: RouteHandler<WithId> = async ({ id }, event): Promise<ConflictDto[]> => {
	const { requests } = await getContainer();
	return (await requests.findConflicts(requireAuth(event), id)).map(toConflictDto);
};
