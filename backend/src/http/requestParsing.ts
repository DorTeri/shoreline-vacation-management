import { AuthUser } from "../domain/authUser";
import { AuthenticationError, ValidationError } from "../domain/errors";
import { AppEvent } from "./types";

/** JSON body of the event (API Gateway may base64-encode it). Empty body = {}. */
export function readJsonBody(event: AppEvent): unknown {
	let raw = event.body;
	if (raw === null || raw === undefined || raw === "") return {};
	if (typeof raw !== "string") return raw;
	if (event.isBase64Encoded) raw = Buffer.from(raw, "base64").toString("utf8");
	try {
		return JSON.parse(raw);
	} catch {
		throw new ValidationError("The request body must be valid JSON.");
	}
}

/**
 * Query string as a plain object. The CEF dev server does not URL-decode values, so we do it here
 * (and drop empty values so `?status=` means "no filter").
 */
export function readQuery(event: AppEvent): Record<string, string> {
	const query: Record<string, string> = {};
	for (const [key, value] of Object.entries(event.queryStringParameters ?? {})) {
		if (value === undefined || value === "") continue;
		try {
			query[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, " "));
		} catch {
			throw new ValidationError(`Malformed query parameter "${key}".`);
		}
	}
	return query;
}

export function readPathParams(event: AppEvent): Record<string, string | undefined> {
	return event.pathParameters ?? {};
}

/** The authenticated caller. The dispatcher guarantees it on non-public routes. */
export function requireAuth(event: AppEvent): AuthUser {
	if (!event.auth) throw new AuthenticationError();
	return event.auth;
}

/** Header lookup that ignores case (API Gateway v1 keeps the client's casing, Node lowercases). */
export function readHeader(event: AppEvent, name: string): string | undefined {
	const wanted = name.toLowerCase();
	for (const [key, value] of Object.entries(event.headers ?? {})) {
		if (key.toLowerCase() === wanted) return value;
	}
	return undefined;
}
