import { beforeEach, describe, expect, it } from "vitest";
import { getContainer } from "../../src/container";
import { VacationRequestEntity } from "../../src/database/entities";
import { ForbiddenError } from "../../src/domain/errors";
import { call } from "../support/api";
import { createRequester, createValidator, day, insertRequest, resetDatabase, TestUser } from "../support/fixtures";

describe("Role permissions", () => {
	let owner: TestUser;
	let validator: TestUser;
	let request: VacationRequestEntity;

	beforeEach(async () => {
		await resetDatabase();
		owner = await createRequester();
		validator = await createValidator();
		request = await insertRequest(owner.user.id, day(10), day(11));
	});

	const edit = { startDate: day(12), endDate: day(13) };

	it.each([
		["PUT", "/requests/:id", edit],
		["POST", "/requests/:id/cancel", undefined],
	])("forbids a validator to %s %s (owners manage their requests)", async (method, path, body) => {
		const res = await call(method, path.replace(":id", request.id), { token: validator.token, body });
		expect(res.status).toBe(403);
		expect(res.body.error.code).toBe("FORBIDDEN");
	});

	it.each([
		["POST", "/requests/:id/approve", undefined],
		["POST", "/requests/:id/reject", { comment: "No" }],
		["GET", "/requests/:id/conflicts", undefined],
		["GET", "/requests/export", undefined],
		["GET", "/users", undefined],
		["GET", "/stats/overview", undefined],
	])("forbids a requester to %s %s, even on their own request", async (method, path, body) => {
		const res = await call(method, path.replace(":id", request.id), { token: owner.token, body });
		expect(res.status).toBe(403);
		expect(res.body.error.code).toBe("FORBIDDEN");
	});

	it("hides a colleague's request from another requester (404 on read, edit and cancel)", async () => {
		const colleague = await createRequester();
		const id = request.id;
		const results = await Promise.all([
			call("GET", `/requests/${id}`, { token: colleague.token }),
			call("PUT", `/requests/${id}`, { token: colleague.token, body: edit }),
			call("POST", `/requests/${id}/cancel`, { token: colleague.token }),
		]);
		expect(results.map((r) => r.status)).toEqual([404, 404, 404]);
	});

	it("checks roles in the services too, not only in root.yaml", async () => {
		const { requests, users, stats } = await getContainer();
		const asRequester = {
			id: owner.user.id,
			email: owner.user.email,
			fullName: owner.user.fullName,
			role: owner.user.role,
		};
		const asValidator = { ...asRequester, id: validator.user.id, role: validator.user.role };

		await expect(
			requests.list(asRequester, { page: 1, pageSize: 10, sort: "createdAt", order: "desc" }),
		).rejects.toBeInstanceOf(ForbiddenError);
		await expect(requests.findConflicts(asRequester, request.id)).rejects.toBeInstanceOf(ForbiddenError);
		await expect(users.list(asRequester)).rejects.toBeInstanceOf(ForbiddenError);
		await expect(stats.overview(asRequester)).rejects.toBeInstanceOf(ForbiddenError);
		await expect(stats.overview(asValidator)).resolves.toMatchObject({ pendingCount: expect.any(Number) });
		await expect(requests.approve(asRequester, request.id, null)).rejects.toBeInstanceOf(ForbiddenError);
		await expect(requests.create(asValidator, { ...edit, reason: null })).rejects.toBeInstanceOf(ForbiddenError);
		await expect(requests.cancel(asValidator, request.id)).rejects.toBeInstanceOf(ForbiddenError);
	});
});
