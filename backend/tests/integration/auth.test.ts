import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { createRequester, createValidator, PASSWORD, resetDatabase } from "../support/fixtures";
import { TEST_ENV } from "../support/testEnv";

describe("Authentication", () => {
	beforeEach(resetDatabase);

	it("logs in with valid credentials (email is case-insensitive) and returns a usable token", async () => {
		const { user } = await createRequester();
		const res = await call("POST", "/auth/login", { body: { email: user.email.toUpperCase(), password: PASSWORD } });
		expect(res.status).toBe(200);
		expect(res.body.user).toMatchObject({ id: user.id, role: "REQUESTER" });
		expect(res.body.user).not.toHaveProperty("passwordHash");

		const me = await call("GET", "/auth/me", { token: res.body.token });
		expect(me.status).toBe(200);
		expect(me.body.email).toBe(user.email);
	});

	it("keeps emails unique regardless of case (database index)", async () => {
		await createRequester({ email: "same@test.io" });
		await expect(createRequester({ email: "SAME@test.io" })).rejects.toThrow(/uq_users_email_lower/);
	});

	it("gives the same 401 for a wrong password and an unknown email", async () => {
		const { user } = await createRequester();
		const wrong = await call("POST", "/auth/login", { body: { email: user.email, password: "nope" } });
		const unknown = await call("POST", "/auth/login", { body: { email: "ghost@test.io", password: PASSWORD } });
		expect(wrong.status).toBe(401);
		expect(unknown.status).toBe(401);
		expect(wrong.body).toEqual(unknown.body);
	});

	it("validates the login DTO", async () => {
		const res = await call("POST", "/auth/login", { body: { email: "not-an-email" } });
		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("VALIDATION_FAILED");
		expect(res.body.error.details.fields.map((f: { field: string }) => f.field)).toEqual(["email", "password"]);
	});

	it("rejects requests without a token, with a bad token, or with an expired token", async () => {
		const { user } = await createRequester();
		const expired = jwt.sign({ email: user.email, name: user.fullName, role: user.role }, TEST_ENV.JWT_SECRET, {
			subject: user.id,
			expiresIn: -10,
		});
		const forged = jwt.sign({ email: user.email, name: user.fullName, role: "VALIDATOR" }, "another-secret-another-secret", {
			subject: user.id,
		});

		for (const token of [undefined, "garbage", expired, forged]) {
			const res = await call("GET", "/requests/mine", { token });
			expect(res.status).toBe(401);
			expect(res.body.error.code).toBe("UNAUTHENTICATED");
		}
	});

	it("authenticates before validating input (anonymous callers learn nothing)", async () => {
		const res = await call("POST", "/requests", { body: { startDate: "garbage" } });
		expect(res.status).toBe(401);
	});

	it("enforces roles declared in root.yaml (403)", async () => {
		const requester = await createRequester();
		const validator = await createValidator();
		expect((await call("GET", "/requests", { token: requester.token })).status).toBe(403);
		expect((await call("GET", "/users", { token: requester.token })).status).toBe(403);
		expect((await call("POST", "/requests", { token: validator.token, body: {} })).status).toBe(403);
		expect((await call("GET", "/requests/mine", { token: validator.token })).status).toBe(403);
	});

	it("returns 404 for unknown routes", async () => {
		const { token } = await createRequester();
		const res = await call("GET", "/nope", { token });
		expect(res.status).toBe(404);
	});
});
