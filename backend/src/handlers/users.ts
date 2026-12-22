import { z } from "zod";
import { getContainer } from "../container";
import { toUserDto, UserDto } from "../dto/auth.dto";
import { BalanceDto, BalanceQuery, balanceQuerySchema } from "../dto/balance.dto";
import { validate } from "../dto/validation";
import { ROLES, Role } from "../domain/enums";
import { readQuery, requireAuth } from "../http/requestParsing";
import { InputParser, RouteHandler } from "../http/types";

// GET /users?role=REQUESTER (validator: feeds the "filter by user" select)
const usersQuerySchema = z.object({ role: z.enum(ROLES).optional() });

export const parseUsersQuery: InputParser<{ role?: Role }> = (event) => validate(usersQuerySchema, readQuery(event));

export const listUsers: RouteHandler<{ role?: Role }> = async ({ role }): Promise<UserDto[]> => {
	const { users } = await getContainer();
	return (await users.list(role)).map(toUserDto);
};

// GET /me/balance?year=2027
export const parseBalanceQuery: InputParser<BalanceQuery> = (event) => validate(balanceQuerySchema, readQuery(event));

export const getMyBalance: RouteHandler<BalanceQuery> = async ({ year }, event): Promise<BalanceDto> => {
	const { balance } = await getContainer();
	return balance.getBalance(requireAuth(event).id, year);
};
