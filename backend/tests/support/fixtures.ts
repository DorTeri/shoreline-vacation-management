import bcrypt from "bcryptjs";
import { getContainer } from "../../src/container";
import { getDataSource } from "../../src/database/data-source";
import { UserEntity, VacationRequestEntity } from "../../src/database/entities";
import { addDays, IsoDate, todayIn } from "../../src/domain/dates";
import { RequestStatus, Role } from "../../src/domain/enums";
import { TEST_ENV } from "./testEnv";

export const PASSWORD = "Password123!";
let passwordHash: string | undefined;
let counter = 0;

export const today = (): IsoDate => todayIn(TEST_ENV.APP_TIMEZONE);
/** A date `offset` days from today. */
export const day = (offset: number): IsoDate => addDays(today(), offset);

/** Next Monday at least `weeksAhead` weeks away: lets tests reason about working days. */
export function monday(weeksAhead = 1): IsoDate {
	let d = day(7 * weeksAhead);
	while (new Date(`${d}T00:00:00Z`).getUTCDay() !== 1) d = addDays(d, 1);
	return d;
}

export async function resetDatabase(): Promise<void> {
	const ds = await getDataSource();
	await ds.query("TRUNCATE notifications, request_history, vacation_requests, users CASCADE");
}

export interface TestUser {
	user: UserEntity;
	token: string;
}

export async function createUser(role: Role, overrides: Partial<UserEntity> = {}): Promise<TestUser> {
	const ds = await getDataSource();
	passwordHash ??= await bcrypt.hash(PASSWORD, 4);
	counter += 1;
	const repo = ds.getRepository(UserEntity);
	const user = await repo.save(
		repo.create({
			email: `${role.toLowerCase()}${counter}@test.io`,
			fullName: `${role === Role.VALIDATOR ? "Val" : "Req"} User ${counter}`,
			role,
			passwordHash,
			annualAllowance: 25,
			...overrides,
		}),
	);
	const { auth } = await getContainer();
	return { user, token: auth.sign(user) };
}

export const createRequester = (overrides?: Partial<UserEntity>) => createUser(Role.REQUESTER, overrides);
export const createValidator = (overrides?: Partial<UserEntity>) => createUser(Role.VALIDATOR, overrides);

/** Inserts a request directly (bypassing the rules), e.g. to set up an approved or past one. */
export async function insertRequest(
	userId: string,
	startDate: IsoDate,
	endDate: IsoDate,
	status: RequestStatus = RequestStatus.PENDING,
): Promise<VacationRequestEntity> {
	const ds = await getDataSource();
	const repo = ds.getRepository(VacationRequestEntity);
	return repo.save(
		repo.create({
			userId,
			startDate,
			endDate,
			status,
			reason: null,
			reviewComment: status === RequestStatus.REJECTED ? "No" : null,
		}),
	);
}
