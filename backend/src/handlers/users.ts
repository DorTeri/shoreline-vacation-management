import { getContainer } from "../container";
import { toUserDto, UserDto } from "../dto/auth.dto";
import { BalanceDto, BalanceQuery, balanceQuerySchema } from "../dto/balance.dto";
import { UsersQuery, usersQuerySchema } from "../dto/user.dto";
import { validate } from "../dto/validation";
import { readQuery, requireAuth } from "../http/requestParsing";
import { InputParser, RouteHandler } from "../http/types";

// GET /users?role=REQUESTER (validator)
export const parseUsersQuery: InputParser<UsersQuery> = (event) => validate(usersQuerySchema, readQuery(event));

export const listUsers: RouteHandler<UsersQuery> = async ({ role }, event): Promise<UserDto[]> => {
	const { users } = await getContainer();
	return (await users.list(requireAuth(event), role)).map(toUserDto);
};

// GET /me/balance?year=2027
export const parseBalanceQuery: InputParser<BalanceQuery> = (event) => validate(balanceQuerySchema, readQuery(event));

export const getMyBalance: RouteHandler<BalanceQuery> = async ({ year }, event): Promise<BalanceDto> => {
	const { balance } = await getContainer();
	return balance.getBalance(requireAuth(event).id, year);
};
