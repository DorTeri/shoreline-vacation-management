import { Role } from "./enums";

/** The authenticated caller, as decoded from the JWT and passed to every service call. */
export interface AuthUser {
	id: string;
	email: string;
	fullName: string;
	role: Role;
}
