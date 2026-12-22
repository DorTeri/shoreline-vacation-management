import { z } from "zod";
import { ROLES } from "../domain/enums";

/** GET /users?role=REQUESTER (feeds the validator's "filter by employee" select). */
export const usersQuerySchema = z.object({ role: z.enum(ROLES).optional() });
export type UsersQuery = z.output<typeof usersQuerySchema>;
