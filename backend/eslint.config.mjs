import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

export default tseslint.config(
	{ ignores: ["dist/", "node_modules/", "src/generated/"] },
	js.configs.recommended,
	...tseslint.configs.recommended,
	{
		rules: {
			eqeqeq: ["error", "always"],
			"@typescript-eslint/no-explicit-any": "error",
			"@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
		},
	},
	{
		// Tests read JSON response bodies loosely (res.body.error.code); typing every body adds noise, not safety.
		files: ["tests/**/*.ts"],
		rules: { "@typescript-eslint/no-explicit-any": "off" },
	},
	prettier,
);
