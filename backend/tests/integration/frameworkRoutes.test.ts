import { beforeEach, describe, expect, it } from "vitest";
import { ErrorCode } from "../../src/domain/errors";
import { call } from "../support/api";
import { createRequester, createValidator, resetDatabase } from "../support/fixtures";

/** The framework's built-in routes answer with their own HTTP result; ours are wrapped as JSON. */
describe("Framework routes next to the API", () => {
	beforeEach(resetDatabase);

	it("serves the API documentation as an HTML page (regression: it used to come back wrapped in JSON)", async () => {
		const res = await call("GET", "/doc");
		expect(res.status).toBe(200);
		expect(String(res.headers["Content-Type"])).toMatch(/^text\/html/);
		expect(res.raw.startsWith("<!DOCTYPE html>")).toBe(true);
		expect(res.raw).not.toContain('"statusCode"');
		expect(res.raw).toContain('id="api-reference"');
		expect(res.raw).toContain("/requests/:id/approve");
	});

	it("serves the OpenAPI spec as JSON with our routes in it", async () => {
		const res = await call("GET", "/doc/spec");
		expect(res.status).toBe(200);
		expect(String(res.headers["Content-Type"])).toMatch(/^application\/json/);
		expect(Object.keys(res.body.paths)).toEqual(expect.arrayContaining(["/requests", "/calendar"]));
		// The documented error codes are exactly the ones the API can send.
		expect([...res.body.components.schemas.Error.properties.error.properties.code.enum].sort()).toEqual(
			Object.values(ErrorCode).sort(),
		);
		// Every response description parsed as text (an unquoted comma in a YAML flow map used to split it).
		for (const operations of Object.values<Record<string, any>>(res.body.paths)) {
			for (const operation of Object.values<any>(operations)) {
				for (const response of Object.values<any>(operation.responses ?? {})) {
					if (!response.$ref) expect(Object.keys(response)).toEqual(expect.arrayContaining(["description"]));
					if (!response.$ref) expect(Object.values(response)).not.toContain(null);
				}
			}
		}
	});

	it("keeps the ops routes validator-only and unwrapped", async () => {
		const requester = await createRequester();
		const validator = await createValidator();
		expect((await call("GET", "/info", { token: requester.token })).status).toBe(403);
		const info = await call("GET", "/info", { token: validator.token });
		expect(info.body).not.toHaveProperty("statusCode");
	});

	it("still wraps our own handlers' results as JSON", async () => {
		const res = await call("GET", "/health");
		expect(res.status).toBe(200);
		expect(String(res.headers["Content-Type"])).toMatch(/json/);
		expect(res.body).not.toHaveProperty("statusCode");
	});
});
