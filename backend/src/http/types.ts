import { APIGatewayProxyStructuredResultV2 } from "commoneventframework";
import { CommonEvent } from "commoneventframework/dist/types/commonEvent";
import { AuthUser } from "../domain/authUser";

/** The framework's CommonEvent, plus the caller identity attached by the dispatcher. */
export interface AppEvent extends CommonEvent {
	auth?: AuthUser;
}

/** `x-inputParser` in root.yaml: turns the raw event into a validated DTO (may throw a ValidationError). */
export type InputParser<T> = (event: AppEvent) => T | Promise<T>;

/** `x-handler` in root.yaml: calls a service and returns a DTO (200) or a full Response. */
export type RouteHandler<I = unknown> = (input: I, event: AppEvent) => Promise<object | APIGatewayProxyStructuredResultV2>;
