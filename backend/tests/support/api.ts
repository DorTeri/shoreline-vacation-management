import { Context } from "commoneventframework";
import { CommonEvent } from "commoneventframework/dist/types/commonEvent";
import { handler } from "../../src/index";

export interface ApiResponse<T = any> {
	status: number;
	body: T;
	headers: Record<string, unknown>;
	raw: string;
}

/**
 * Calls the real Lambda handler with a CommonEvent, exactly like the CEF dev server does:
 * routing (root.yaml), route policy, DTO parsing, services, database. No HTTP server needed.
 */
export async function call<T = any>(
	method: string,
	path: string,
	options: { token?: string; body?: unknown; query?: Record<string, string> } = {},
): Promise<ApiResponse<T>> {
	const event: CommonEvent = {
		path,
		method,
		body: options.body === undefined ? null : JSON.stringify(options.body),
		pathParameters: {},
		queryStringParameters: options.query ?? {},
		headers: {
			"content-type": "application/json",
			...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
		},
		version: "commonEvent",
	};
	const result = await handler(event, {} as Context);
	const raw = typeof result.body === "string" ? result.body : "";
	const headers = (result.headers ?? {}) as Record<string, unknown>;
	const isJson = String(headers["Content-Type"] ?? "").includes("json");
	return { status: result.statusCode ?? 200, body: isJson && raw ? JSON.parse(raw) : raw, headers, raw };
}
