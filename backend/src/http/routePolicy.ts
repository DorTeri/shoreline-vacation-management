import * as fs from "node:fs";
import * as yaml from "js-yaml";
import { ROLES, Role } from "../domain/enums";

/**
 * Who may call a route, declared next to the route in root.yaml with `x-auth`:
 *   x-auth: public            no token needed
 *   x-auth: authenticated     any signed-in user (also the default: routes are closed unless opened)
 *   x-auth: VALIDATOR         or a list: [REQUESTER, VALIDATOR]
 */
export type RoutePolicy = { public: true } | { public: false; roles: Role[] | "any" };

const AUTHENTICATED: RoutePolicy = { public: false, roles: "any" };

/** Built-in CEF routes are not in root.yaml. The docs are public; runtime/ops routes are validator-only. */
const BUILTIN_POLICIES: Record<string, RoutePolicy> = {
	"GET /doc": { public: true },
	"GET /doc/spec": { public: true },
	"GET /context": { public: false, roles: [Role.VALIDATOR] },
	"GET /dependencies": { public: false, roles: [Role.VALIDATOR] },
	"GET /info": { public: false, roles: [Role.VALIDATOR] },
	"POST /parameter-store/flush": { public: false, roles: [Role.VALIDATOR] },
	"POST /parameter-store/reload": { public: false, roles: [Role.VALIDATOR] },
};

export const routeKey = (method: string, path: string) => `${method.toUpperCase()} ${path}`;

export function parsePolicy(value: unknown, where: string): RoutePolicy {
	if (value === undefined || value === "authenticated") return AUTHENTICATED;
	if (value === "public") return { public: true };
	const roles = Array.isArray(value) ? value : [value];
	for (const role of roles) {
		if (!ROLES.includes(role as Role)) {
			throw new Error(`[routePolicy] ${where}: unknown x-auth value "${String(role)}"`);
		}
	}
	return { public: false, roles: roles as Role[] };
}

/** Reads every route's `x-auth` once at cold start. An invalid value stops the app (fail fast). */
export function loadRoutePolicies(yamlPath: string): Map<string, RoutePolicy> {
	const spec = yaml.load(fs.readFileSync(yamlPath, "utf8")) as { paths?: Record<string, Record<string, Record<string, unknown>>> };
	const policies = new Map<string, RoutePolicy>(Object.entries(BUILTIN_POLICIES));
	for (const [path, methods] of Object.entries(spec.paths ?? {})) {
		for (const [method, operation] of Object.entries(methods)) {
			const key = routeKey(method, path);
			policies.set(key, parsePolicy(operation?.["x-auth"], key));
		}
	}
	return policies;
}

/** Unknown route => closed (authenticated). */
export function policyFor(policies: Map<string, RoutePolicy>, method: string, path: string): RoutePolicy {
	return policies.get(routeKey(method, path)) ?? AUTHENTICATED;
}
