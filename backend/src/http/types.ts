import { buildCommonEvent, Response } from "commoneventframework";
import { AuthUser } from "../domain/authUser";

/** The framework's normalised event (derived from its public API, not from its build folder). */
export type CommonEvent = ReturnType<typeof buildCommonEvent>;

/** The framework's CommonEvent, plus the caller identity attached by the dispatcher. */
export interface AppEvent extends CommonEvent {
	auth?: AuthUser;
}

/** `x-inputParser` in root.yaml: turns the raw event into a validated DTO (may throw a ValidationError). */
export type InputParser<T> = (event: AppEvent) => T | Promise<T>;

/** `x-handler` in root.yaml: calls a service and returns a DTO (sent as 200) or a framework Response. */
export type RouteHandler<I = unknown> = (input: I, event: AppEvent) => Promise<object | Response>;
