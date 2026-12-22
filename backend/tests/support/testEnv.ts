/** Environment for the test run: a dedicated database, never the dev one. */
export const TEST_ENV = {
	NODE_ENV: "test",
	DB_NAME: process.env.TEST_DB_NAME ?? "vacation_management_test",
	JWT_SECRET: "test-secret-test-secret-test-secret",
	JWT_EXPIRES_IN: "1h",
	APP_TIMEZONE: "Europe/Paris",
	DB_LOGGING: "false",
} as const;

export function applyTestEnv(): void {
	Object.assign(process.env, TEST_ENV);
}
