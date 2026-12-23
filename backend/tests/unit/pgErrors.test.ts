import { DatabaseError } from "pg";
import { QueryFailedError } from "typeorm";
import { describe, expect, it } from "vitest";
import { translateDatabaseError } from "../../src/database/pgErrors";
import { ConflictError, ErrorCode } from "../../src/domain/errors";

const pgFailure = (code: string) => {
	const driverError = new DatabaseError("aborted by PostgreSQL", 0, "error");
	driverError.code = code;
	return new QueryFailedError("UPDATE …", [], driverError);
};

describe("translateDatabaseError: a transaction PostgreSQL aborted to resolve a conflict", () => {
	it.each([
		["40P01", "deadlock detected"],
		["40001", "serialization failure"],
	])("%s (%s) becomes 409 CONCURRENT_UPDATE, not a 500", (code) => {
		const translated = translateDatabaseError(pgFailure(code));
		expect(translated).toBeInstanceOf(ConflictError);
		expect(translated?.code).toBe(ErrorCode.CONCURRENT_UPDATE);
	});

	it("leaves other database errors to the generic handler", () => {
		expect(translateDatabaseError(pgFailure("57014"))).toBeUndefined();
	});
});
