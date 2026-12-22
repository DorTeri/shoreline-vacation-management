import { z } from "zod";

const DURATION = /^(\d+)([smhd])$/;
const SECONDS_PER_UNIT = { s: 1, m: 60, h: 3600, d: 86_400 } as const;

function isTimeZone(value: string): boolean {
	try {
		new Intl.DateTimeFormat("en", { timeZone: value });
		return true;
	} catch {
		return false;
	}
}

/** "8h" -> 28800. Only called on values that passed the env schema. */
export function durationToSeconds(value: string): number {
	const match = DURATION.exec(value);
	if (!match) throw new Error(`Invalid duration "${value}"`);
	return Number(match[1]) * SECONDS_PER_UNIT[match[2] as keyof typeof SECONDS_PER_UNIT];
}

/**
 * Environment is validated once, lazily: the Common Event Framework loads `.env`
 * asynchronously (`loadEnv()`), so reading `process.env` at import time would be too early.
 */
const envSchema = z.object({
	NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
	DB_HOST: z.string().default("localhost"),
	DB_PORT: z.coerce.number().int().positive().default(5432),
	DB_USER: z.string().default("postgres"),
	DB_PASSWORD: z.string().default(""),
	DB_NAME: z.string().min(1).default("vacation_management"),
	DB_LOGGING: z
		.string()
		.default("false")
		.transform((v) => v === "true" || v === "1"),
	JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
	JWT_EXPIRES_IN: z
		.string()
		.default("8h")
		.refine((value) => DURATION.test(value), "JWT_EXPIRES_IN must look like 30m, 8h or 1d"),
	APP_TIMEZONE: z
		.string()
		.default("Europe/Paris")
		.refine(isTimeZone, "APP_TIMEZONE must be an IANA time zone, e.g. Europe/Paris"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
	if (!cached) {
		const parsed = envSchema.safeParse(process.env);
		if (!parsed.success) {
			const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
			throw new Error(`Invalid environment configuration: ${problems}`);
		}
		cached = parsed.data;
	}
	return cached;
}
