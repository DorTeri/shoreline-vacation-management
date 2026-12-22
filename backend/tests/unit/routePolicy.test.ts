import * as fs from "node:fs";
import * as path from "node:path";
import * as yaml from "js-yaml";
import { describe, expect, it } from "vitest";
import { loadRoutePolicies, parsePolicy, policyFor } from "../../src/http/routePolicy";

const ROOT_YAML = path.resolve(__dirname, "../../src/root.yaml");

describe("route policies (x-auth in root.yaml)", () => {
	it("parses the supported values", () => {
		expect(parsePolicy("public", "x")).toEqual({ public: true });
		expect(parsePolicy("authenticated", "x")).toEqual({ public: false, roles: "any" });
		expect(parsePolicy("VALIDATOR", "x")).toEqual({ public: false, roles: ["VALIDATOR"] });
		expect(parsePolicy(["REQUESTER", "VALIDATOR"], "x")).toEqual({
			public: false,
			roles: ["REQUESTER", "VALIDATOR"],
		});
	});

	it("fails fast on an unknown role", () => {
		expect(() => parsePolicy("ADMIN", "GET /x")).toThrow(/invalid x-auth/);
		expect(() => parsePolicy([], "GET /x")).toThrow(/invalid x-auth/);
	});

	it("is closed by default (missing x-auth or unknown route = authenticated)", () => {
		expect(parsePolicy(undefined, "x")).toEqual({ public: false, roles: "any" });
		expect(policyFor(new Map(), "GET", "/whatever")).toEqual({ public: false, roles: "any" });
	});

	it("every route in root.yaml declares x-auth explicitly, and only health and login are public", () => {
		const spec = yaml.load(fs.readFileSync(ROOT_YAML, "utf8")) as {
			paths: Record<string, Record<string, Record<string, unknown>>>;
		};
		const publicRoutes: string[] = [];
		for (const [route, methods] of Object.entries(spec.paths)) {
			for (const [method, op] of Object.entries(methods)) {
				expect(op["x-auth"], `${method.toUpperCase()} ${route} has no x-auth`).toBeDefined();
				if (op["x-auth"] === "public") publicRoutes.push(`${method.toUpperCase()} ${route}`);
			}
		}
		expect(publicRoutes).toEqual(["GET /health", "POST /auth/login"]);
		expect(loadRoutePolicies(ROOT_YAML).get("POST /requests/:id/approve")).toEqual({
			public: false,
			roles: ["VALIDATOR"],
		});
	});
});
