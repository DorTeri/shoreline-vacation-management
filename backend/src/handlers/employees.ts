import { Response } from "commoneventframework";
import { getContainer } from "../container";
import {
	CreateEmployeeInput,
	createEmployeeSchema,
	EmployeeDto,
	toEmployeeDto,
	UpdateEmployeeInput,
	updateEmployeeSchema,
} from "../dto/employee.dto";
import { validate } from "../dto/validation";
import { idParamSchema } from "../dto/vacationRequest.dto";
import { readJsonBody, readPathParams, requireAuth } from "../http/requestParsing";
import { AppEvent, InputParser, RouteHandler } from "../http/types";

// Feature "employee management" (validators only, see x-auth in root.yaml).

type WithId<T = object> = T & { id: string };

const parseId = (event: AppEvent) => validate(idParamSchema, readPathParams(event)).id;

export const parseCreateEmployee: InputParser<CreateEmployeeInput> = (event) =>
	validate(createEmployeeSchema, readJsonBody(event));

export const parseUpdateEmployee: InputParser<WithId<UpdateEmployeeInput>> = (event) => ({
	id: parseId(event),
	...validate(updateEmployeeSchema, readJsonBody(event)),
});

export const parseEmployeeId: InputParser<WithId> = (event) => ({ id: parseId(event) });

// GET /employees
export const listEmployees: RouteHandler = async (_input, event): Promise<EmployeeDto[]> => {
	const { employees } = await getContainer();
	return (await employees.list(requireAuth(event))).map(toEmployeeDto);
};

// POST /employees
export const createEmployee: RouteHandler<CreateEmployeeInput> = async (input, event) => {
	const { employees } = await getContainer();
	return new Response(201, toEmployeeDto(await employees.create(requireAuth(event), input)));
};

// PUT /employees/:id
export const updateEmployee: RouteHandler<WithId<UpdateEmployeeInput>> = async (
	{ id, ...input },
	event,
): Promise<EmployeeDto> => {
	const { employees } = await getContainer();
	return toEmployeeDto(await employees.update(requireAuth(event), id, input));
};

// POST /employees/:id/deactivate
export const deactivateEmployee: RouteHandler<WithId> = async ({ id }, event): Promise<EmployeeDto> => {
	const { employees } = await getContainer();
	return toEmployeeDto(await employees.deactivate(requireAuth(event), id));
};

// POST /employees/:id/reactivate
export const reactivateEmployee: RouteHandler<WithId> = async ({ id }, event): Promise<EmployeeDto> => {
	const { employees } = await getContainer();
	return toEmployeeDto(await employees.reactivate(requireAuth(event), id));
};
