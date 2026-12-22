import {
	APIGatewayProxyStructuredResultV2,
	buildCommonEvent,
	getRouteConfig,
	LambdaEvent,
	resolveHandlerRef,
	Response,
} from "commoneventframework";
import { getContainer } from "../container";
import { NotFoundError } from "../domain/errors";
import { authenticate } from "./authenticate";
import { toErrorResponse } from "./errorResponse";
import { loadRoutePolicies, policyFor } from "./routePolicy";
import { AppEvent, InputParser, RouteHandler } from "./types";

/**
 * Request pipeline on top of the Common Event Framework:
 *   normalize event -> match route (root.yaml) -> route policy (x-auth) -> x-inputParser (DTO)
 *   -> x-handler (service call) -> response; any thrown error -> toErrorResponse.
 * Authentication runs before parsing, so an anonymous caller never learns about validation rules.
 */
export function createDispatcher(options: { yamlPath: string }) {
	const policies = loadRoutePolicies(options.yamlPath);
	let routesLoaded = false;

	return async function dispatch(rawEvent: LambdaEvent): Promise<APIGatewayProxyStructuredResultV2> {
		try {
			// First call: hand the framework our root.yaml path explicitly (its own lookup relies on process.argv).
			const event: AppEvent = routesLoaded
				? buildCommonEvent(rawEvent)
				: buildCommonEvent(rawEvent, options.yamlPath);
			routesLoaded = true;

			const route = getRouteConfig(event);
			if (!route?.handler) throw new NotFoundError("Route");

			const container = await getContainer();
			event.auth = await authenticate(event, policyFor(policies, route.method, route.path), container.auth);

			// The framework registry stores plain functions; root.yaml + codegen guarantee these signatures.
			const handler = resolveHandlerRef(route.handler) as RouteHandler | undefined;
			if (!handler) throw new Error(`Handler "${route.handler}" is not registered (run npm run codegen).`);
			const parser = route.inputParser
				? (resolveHandlerRef(route.inputParser) as InputParser<unknown> | undefined)
				: undefined;
			if (route.inputParser && !parser) throw new Error(`Input parser "${route.inputParser}" is not registered.`);

			const input = parser ? await parser(event) : {};
			if (input instanceof Response) return input;

			const result = await handler(input, event);
			return result instanceof Response ? result : new Response(200, result);
		} catch (error) {
			return toErrorResponse(error);
		}
	};
}
