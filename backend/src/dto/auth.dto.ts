import { z } from "zod";
import { UserEntity } from "../database/entities";
import { Role } from "../domain/enums";

export const loginSchema = z.object({
	email: z.email({ error: "Must be a valid email." }).trim().toLowerCase(),
	password: z.string({ error: "Required." }).min(1, { message: "Required." }),
});
export type LoginDto = z.output<typeof loginSchema>;

export interface UserDto {
	id: string;
	email: string;
	fullName: string;
	role: Role;
	annualAllowance: number;
}

export interface LoginResponseDto {
	token: string;
	expiresIn: string;
	user: UserDto;
}

export const toUserDto = (u: UserEntity): UserDto => ({
	id: u.id,
	email: u.email,
	fullName: u.fullName,
	role: u.role,
	annualAllowance: u.annualAllowance,
});
