import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		environment: "node",
		include: ["tests/**/*.test.ts"],
		globalSetup: ["tests/support/globalSetup.ts"],
		setupFiles: ["tests/support/setupFile.ts"],
		// Integration files share one database: run files one after another.
		fileParallelism: false,
		testTimeout: 20_000,
		hookTimeout: 30_000,
	},
});
