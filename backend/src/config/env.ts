import { z } from "zod";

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
	JWT_EXPIRES_IN: z.string().default("8h"),
	APP_TIMEZONE: z.string().default("Europe/Paris"),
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
