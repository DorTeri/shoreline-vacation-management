import { z } from "zod";
import { UserEntity } from "../database/entities";
import { DEFAULT_ANNUAL_ALLOWANCE, MAX_ANNUAL_ALLOWANCE, MAX_TEXT_LENGTH, PASSWORD_LENGTH } from "../domain/limits";

/** Normalised like the login DTO (trimmed, lower-case), so the stored email is the one people sign in with. */
const emailSchema = z
	.string({ error: "Must be a valid email." })
	.trim()
	.toLowerCase()
	.pipe(
		z
			.email({ error: "Must be a valid email." })
			.max(MAX_TEXT_LENGTH.email, { message: `Must be at most ${MAX_TEXT_LENGTH.email} characters.` }),
	);

const fullNameSchema = z
	.string({ error: "Required." })
	.trim()
	.min(1, { message: "Required." })
	.max(MAX_TEXT_LENGTH.fullName, { message: `Must be at most ${MAX_TEXT_LENGTH.fullName} characters.` });

const allowanceSchema = z
	.number({ error: "Must be a whole number of days." })
	.int({ message: "Must be a whole number of days." })
	.min(0, { message: "Cannot be negative." })
	.max(MAX_ANNUAL_ALLOWANCE, { message: `Must be at most ${MAX_ANNUAL_ALLOWANCE} days.` });

const passwordSchema = z
	.string({ error: "Required." })
	.min(PASSWORD_LENGTH.min, { message: `Must be at least ${PASSWORD_LENGTH.min} characters.` })
	.refine((value) => Buffer.byteLength(value, "utf8") <= PASSWORD_LENGTH.max, {
		message: `Must be at most ${PASSWORD_LENGTH.max} bytes.`,
	});

/** POST /employees. Accounts created here are always requesters; the role is not an input. */
export const createEmployeeSchema = z.strictObject({
	fullName: fullNameSchema,
	email: emailSchema,
	password: passwordSchema,
	annualAllowance: allowanceSchema.default(DEFAULT_ANNUAL_ALLOWANCE),
});
export type CreateEmployeeInput = z.output<typeof createEmployeeSchema>;

/** PUT /employees/:id. The password is not edited here. */
export const updateEmployeeSchema = z.strictObject({
	fullName: fullNameSchema,
	email: emailSchema,
	annualAllowance: allowanceSchema,
});
export type UpdateEmployeeInput = z.output<typeof updateEmployeeSchema>;

export interface EmployeeDto {
	id: string;
	email: string;
	fullName: string;
	annualAllowance: number;
	isActive: boolean;
	createdAt: string;
}

/** Explicit fields: the password hash never leaves the service, even if a query selected it. */
export const toEmployeeDto = (u: UserEntity): EmployeeDto => ({
	id: u.id,
	email: u.email,
	fullName: u.fullName,
	annualAllowance: u.annualAllowance,
	isActive: u.isActive,
	createdAt: u.createdAt.toISOString(),
});
