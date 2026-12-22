import { DataSource } from "typeorm";
import { UserEntity } from "../database/entities";
import { AuthUser } from "../domain/authUser";
import { Role } from "../domain/enums";
import { assertCanSeeTeamRequests } from "../domain/vacationRules";

export class UserService {
	constructor(private readonly ds: DataSource) {}

	async list(actor: AuthUser, role?: Role): Promise<UserEntity[]> {
		assertCanSeeTeamRequests(actor.role);
		return this.ds.getRepository(UserEntity).find({
			where: role ? { role } : {},
			order: { fullName: "ASC" },
		});
	}
}
