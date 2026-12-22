import { z } from "zod";
import { isIsoDate, isSupportedYear, SUPPORTED_YEARS } from "../domain/dates";
import { ValidationError } from "../domain/errors";

/** Parses `data` with a zod schema, or throws a 400 listing every invalid field. */
export function validate<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
	const result = schema.safeParse(data);
	if (!result.success) {
		throw new ValidationError("The request is invalid.", {
			fields: result.error.issues.map((issue) => ({
				field: issue.path.join(".") || "(root)",
				message: issue.message,
			})),
		});
	}
	return result.data;
}

export const isoDateSchema = z
	.string({ error: "Required (YYYY-MM-DD)." })
	.refine(isIsoDate, { message: "Must be a valid date in YYYY-MM-DD format.", abort: true })
	.refine((date) => isSupportedYear(Number(date.slice(0, 4))), {
		message: `Must be between ${SUPPORTED_YEARS.min} and ${SUPPORTED_YEARS.max}.`,
	});

export const yearSchema = z.coerce.number().int().min(SUPPORTED_YEARS.min).max(SUPPORTED_YEARS.max);

export const uuidSchema = z.uuid({ error: "Must be a valid id." });

/** Optional free text: trimmed, empty becomes null. */
export const optionalTextSchema = (max: number) =>
	z
		.string()
		.trim()
		.max(max, { message: `Must be at most ${max} characters.` })
		.nullish()
		.transform((value) => (value ? value : null));
