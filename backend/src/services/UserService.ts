import { DataSource } from "typeorm";
import { UserEntity } from "../database/entities";
import { Role } from "../domain/enums";

export class UserService {
	constructor(private readonly ds: DataSource) {}

	list(role?: Role): Promise<UserEntity[]> {
		return this.ds.getRepository(UserEntity).find({
			where: role ? { role } : {},
			order: { fullName: "ASC" },
		});
	}
}
