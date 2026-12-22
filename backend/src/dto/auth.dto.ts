import { z } from "zod";
import { UserEntity } from "../database/entities";
import { Role } from "../domain/enums";

export const loginSchema = z.strictObject({
	// Normalise first, then check the format: " Alice@Example.com " is a valid login.
	email: z
		.string({ error: "Must be a valid email." })
		.trim()
		.toLowerCase()
		.pipe(z.email({ error: "Must be a valid email." })),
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
