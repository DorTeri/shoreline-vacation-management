import { AuthUser } from "../domain/authUser";
import { AuthenticationError, ErrorCode, ForbiddenError } from "../domain/errors";
import { AuthService } from "../services/AuthService";
import { readHeader } from "./requestParsing";
import { RoutePolicy } from "./routePolicy";
import { AppEvent } from "./types";

/** Applies a route policy: 401 without a valid token or for a deleted user, 403 when the role is not allowed. */
export async function authenticate(
	event: AppEvent,
	policy: RoutePolicy,
	auth: AuthService,
): Promise<AuthUser | undefined> {
	if (policy.public) return undefined;

	const header = readHeader(event, "authorization");
	const match = header?.match(/^Bearer\s+(.+)$/i);
	if (!match) throw new AuthenticationError(ErrorCode.UNAUTHENTICATED, "Authentication required.");

	const user = await auth.authenticate(match[1].trim());
	if (policy.roles !== "any" && !policy.roles.includes(user.role)) {
		throw new ForbiddenError(`This action requires the ${policy.roles.join(" or ")} role.`);
	}
	return user;
}
