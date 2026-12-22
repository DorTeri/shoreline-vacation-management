import { APIGatewayProxyStructuredResultV2, Response } from "commoneventframework";
import { translateDatabaseError } from "../database/pgErrors";
import { DomainError, ErrorCode } from "../domain/errors";

export interface ErrorBody {
	error: { code: ErrorCode; message: string; details?: unknown };
}

/** The single place where failures become HTTP. Unknown errors are logged, never leaked. */
export function toErrorResponse(error: unknown): APIGatewayProxyStructuredResultV2 {
	const known = error instanceof DomainError ? error : translateDatabaseError(error);
	if (known) {
		const body: ErrorBody = { error: { code: known.code, message: known.message, details: known.details } };
		return new Response(known.status, body);
	}
	console.error("[api] Unhandled error", error);
	const body: ErrorBody = {
		error: { code: ErrorCode.INTERNAL_ERROR, message: "Something went wrong. Please try again." },
	};
	return new Response(500, body);
}
