import { getContainer } from "../container";
import { getEnv } from "../config/env";
import { LoginDto, loginSchema, LoginResponseDto, toUserDto, UserDto } from "../dto/auth.dto";
import { validate } from "../dto/validation";
import { readJsonBody, requireAuth } from "../http/requestParsing";
import { InputParser, RouteHandler } from "../http/types";

// POST /auth/login
export const parseLogin: InputParser<LoginDto> = (event) => validate(loginSchema, readJsonBody(event));

export const login: RouteHandler<LoginDto> = async (input): Promise<LoginResponseDto> => {
	const { auth } = await getContainer();
	const { token, user } = await auth.login(input.email, input.password);
	return { token, expiresIn: getEnv().JWT_EXPIRES_IN, user: toUserDto(user) };
};

// GET /auth/me
export const me: RouteHandler = async (_input, event): Promise<UserDto> => {
	const { auth } = await getContainer();
	return toUserDto(await auth.me(requireAuth(event)));
};
