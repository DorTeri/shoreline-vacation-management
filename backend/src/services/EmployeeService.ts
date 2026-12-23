import bcrypt from "bcryptjs";
import { DataSource, EntityManager } from "typeorm";
import { UserEntity, VacationRequestEntity } from "../database/entities";
import { AuthUser } from "../domain/authUser";
import { Clock, SUPPORTED_YEARS } from "../domain/dates";
import { RequestStatus, Role } from "../domain/enums";
import { ConflictError, ErrorCode, NotFoundError } from "../domain/errors";
import {
	assertAllowanceCoversReserved,
	assertCanManageEmployees,
	assertManageableEmployee,
	assertNoPendingRequests,
} from "../domain/vacationRules";
import { CreateEmployeeInput, UpdateEmployeeInput } from "../dto/employee.dto";
import { BCRYPT_ROUNDS } from "./AuthService";
import { BalanceService } from "./BalanceService";

/**
 * Feature "employee management": validators create, edit, deactivate and reactivate requester accounts.
 * Writes lock the employee's row, like vacation requests do, so an allowance change and a new request
 * for the same person run one after the other and the balance rule always sees the final numbers.
 */
export class EmployeeService {
	constructor(
		private readonly ds: DataSource,
		private readonly clock: Clock,
		private readonly balance: BalanceService,
	) {}

	async list(actor: AuthUser): Promise<UserEntity[]> {
		assertCanManageEmployees(actor.role);
		return this.ds.getRepository(UserEntity).find({
			where: { role: Role.REQUESTER },
			order: { fullName: "ASC", id: "ASC" },
		});
	}

	async create(actor: AuthUser, input: CreateEmployeeInput): Promise<UserEntity> {
		assertCanManageEmployees(actor.role);
		const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
		return this.ds.transaction(async (m) => {
			await this.assertEmailFree(m, input.email);
			const repo = m.getRepository(UserEntity);
			// A unique index backs the check above if two validators create the same email at once.
			const { id } = await repo.save(
				repo.create({
					email: input.email,
					fullName: input.fullName,
					passwordHash,
					role: Role.REQUESTER,
					annualAllowance: input.annualAllowance,
					isActive: true,
				}),
			);
			return repo.findOneByOrFail({ id });
		});
	}

	async update(actor: AuthUser, id: string, input: UpdateEmployeeInput): Promise<UserEntity> {
		assertCanManageEmployees(actor.role);
		return this.ds.transaction(async (m) => {
			const employee = await this.lockEmployee(m, id);
			if (input.email !== employee.email) await this.assertEmailFree(m, input.email, id);
			if (input.annualAllowance !== employee.annualAllowance) {
				// Past years are closed: the new value must cover this year and every later one.
				const currentYear = Number(this.clock.today().slice(0, 4));
				const usage = await this.balance.usage(m, id, currentYear, SUPPORTED_YEARS.max);
				assertAllowanceCoversReserved(input.annualAllowance, usage.total);
			}
			Object.assign(employee, input);
			return m.getRepository(UserEntity).save(employee);
		});
	}

	async deactivate(actor: AuthUser, id: string): Promise<UserEntity> {
		assertCanManageEmployees(actor.role);
		return this.ds.transaction(async (m) => {
			const employee = await this.lockEmployee(m, id);
			// The lock also waits for a request being submitted by this employee, so none can slip in.
			const pending = await m
				.getRepository(VacationRequestEntity)
				.countBy({ userId: id, status: RequestStatus.PENDING });
			assertNoPendingRequests(pending);
			employee.isActive = false;
			return m.getRepository(UserEntity).save(employee);
		});
	}

	async reactivate(actor: AuthUser, id: string): Promise<UserEntity> {
		assertCanManageEmployees(actor.role);
		return this.ds.transaction(async (m) => {
			const employee = await this.lockEmployee(m, id);
			employee.isActive = true;
			return m.getRepository(UserEntity).save(employee);
		});
	}

	/** Same lock as VacationRequestService.lockUser (see there why FOR NO KEY UPDATE), so the two serialize. */
	private async lockEmployee(m: EntityManager, id: string): Promise<UserEntity> {
		const user = await m.getRepository(UserEntity).findOne({ where: { id }, lock: { mode: "for_no_key_update" } });
		if (!user) throw new NotFoundError("Employee");
		assertManageableEmployee(user.role);
		return user;
	}

	/** Emails are stored lower-case and unique case-insensitively (see the login DTO and uq_users_email_lower). */
	private async assertEmailFree(m: EntityManager, email: string, exceptId?: string): Promise<void> {
		const query = m.getRepository(UserEntity).createQueryBuilder("u").where("lower(u.email) = :email", { email });
		if (exceptId) query.andWhere("u.id <> :exceptId", { exceptId });
		if (await query.getExists()) {
			throw new ConflictError(ErrorCode.EMAIL_TAKEN, "Another account already uses this email.");
		}
	}
}
