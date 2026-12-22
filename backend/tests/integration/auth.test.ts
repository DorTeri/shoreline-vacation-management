import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it } from "vitest";
import { getDataSource } from "../../src/database/data-source";
import { UserEntity } from "../../src/database/entities";
import { Role } from "../../src/domain/enums";
import { call } from "../support/api";
import { createRequester, createValidator, PASSWORD, resetDatabase } from "../support/fixtures";
import { TEST_ENV } from "../support/testEnv";

describe("Authentication", () => {
	beforeEach(resetDatabase);

	it("logs in with valid credentials (email is case-insensitive) and returns a usable token", async () => {
		const { user } = await createRequester();
		const res = await call("POST", "/auth/login", {
			body: { email: user.email.toUpperCase(), password: PASSWORD },
		});
		expect(res.status).toBe(200);
		expect(res.body.user).toMatchObject({ id: user.id, role: "REQUESTER" });
		expect(res.body.user).not.toHaveProperty("passwordHash");

		const me = await call("GET", "/auth/me", { token: res.body.token });
		expect(me.status).toBe(200);
		expect(me.body.email).toBe(user.email);
	});

	it("trims and lower-cases the email before checking it", async () => {
		const { user } = await createRequester();
		const res = await call("POST", "/auth/login", {
			body: { email: `  ${user.email.toUpperCase()} `, password: PASSWORD },
		});
		expect(res.status).toBe(200);
		expect(res.body.user.id).toBe(user.id);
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
		const forged = jwt.sign(
			{ email: user.email, name: user.fullName, role: "VALIDATOR" },
			"another-secret-another-secret",
			{
				subject: user.id,
			},
		);

		for (const token of [undefined, "garbage", expired, forged]) {
			const res = await call("GET", "/requests/mine", { token });
			expect(res.status).toBe(401);
			expect(res.body.error.code).toBe("UNAUTHENTICATED");
		}
	});

	it("refuses a well-signed token whose claims have the wrong shape", async () => {
		const { user } = await createRequester();
		const noRole = jwt.sign({ email: user.email, name: user.fullName }, TEST_ENV.JWT_SECRET, { subject: user.id });
		const notUuid = jwt.sign({ email: user.email, name: user.fullName, role: user.role }, TEST_ENV.JWT_SECRET, {
			subject: "admin",
		});
		for (const token of [noRole, notUuid]) {
			const res = await call("GET", "/auth/me", { token });
			expect(res.status).toBe(401);
			expect(res.body.error.code).toBe("UNAUTHENTICATED");
		}
	});

	it("refuses the still-valid token of a deleted user on every route", async () => {
		const { user, token } = await createRequester();
		const ds = await getDataSource();
		await ds.getRepository(UserEntity).delete({ id: user.id });
		for (const path of ["/auth/me", "/requests/mine", "/calendar?from=2027-01-01&to=2027-01-31"]) {
			const [route, query] = path.split("?");
			const res = await call("GET", route, { token, query: Object.fromEntries(new URLSearchParams(query)) });
			expect(res.status, path).toBe(401);
			expect(res.body.error.code).toBe("UNAUTHENTICATED");
		}
	});

	it("applies the role stored in the database, not the one in the token", async () => {
		const { user, token } = await createRequester();
		const ds = await getDataSource();
		await ds.getRepository(UserEntity).update({ id: user.id }, { role: Role.VALIDATOR });
		expect((await call("GET", "/requests", { token })).status).toBe(200);
		expect((await call("GET", "/requests/mine", { token })).status).toBe(403);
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

	it("exposes a public health check that pings the database", async () => {
		const res = await call("GET", "/health");
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ status: "ok", database: "ok" });
	});

	it("returns 404 for unknown routes", async () => {
		const { token } = await createRequester();
		const res = await call("GET", "/nope", { token });
		expect(res.status).toBe(404);
	});
});
