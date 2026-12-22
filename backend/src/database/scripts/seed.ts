import { loadEnv } from "commoneventframework";
import bcrypt from "bcryptjs";
import { DataSource, EntityManager } from "typeorm";
import { getEnv } from "../../config/env";
import { addDays, todayIn } from "../../domain/dates";
import { HistoryAction, NotificationType, RequestStatus, Role } from "../../domain/enums";
import { BCRYPT_ROUNDS } from "../../services/AuthService";
import { createDataSource } from "../data-source";
import { NotificationEntity, RequestHistoryEntity, UserEntity, VacationRequestEntity } from "../entities";
import { DEFAULT_ANNUAL_ALLOWANCE } from "../../domain/limits";

export const DEMO_PASSWORD = "Password123!";

const USERS = [
	{ key: "claire", email: "claire@example.com", fullName: "Claire Dubois", role: Role.VALIDATOR },
	{ key: "alice", email: "alice@example.com", fullName: "Alice Martin", role: Role.REQUESTER },
	{ key: "bob", email: "bob@example.com", fullName: "Bob Cohen", role: Role.REQUESTER },
	{ key: "carla", email: "carla@example.com", fullName: "Carla Rossi", role: Role.REQUESTER },
	{ key: "david", email: "david@example.com", fullName: "David Levi", role: Role.REQUESTER },
] as const;

type Key = (typeof USERS)[number]["key"];

/**
 * `npm run db:seed`: resets the demo data (deletes every user and request first). Never on startup.
 * Dates are relative to today so the calendar always has something to show.
 */
export async function seed(ds: DataSource): Promise<void> {
	const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_ROUNDS);
	await ds.transaction(async (m) => {
		await m.query("TRUNCATE notifications, request_history, vacation_requests, users CASCADE");
		await insertDemoData(m, passwordHash);
	});
}

/**
 * Startup: adds the demo data only to a database that has no users at all, so it never touches
 * existing employees, requests or allowances. Returns whether it seeded. An advisory lock keeps two
 * backends starting at the same moment from seeding twice.
 */
export async function seedIfEmpty(ds: DataSource): Promise<boolean> {
	const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_ROUNDS);
	return ds.transaction(async (m) => {
		await m.query("SELECT pg_advisory_xact_lock(hashtext('demo_seed'))");
		if (await m.getRepository(UserEntity).exists()) return false;
		await insertDemoData(m, passwordHash);
		return true;
	});
}

/** The demo users and requests. Rows bypass the services on purpose (e.g. a past approved vacation). */
async function insertDemoData(m: EntityManager, passwordHash: string): Promise<void> {
	const today = todayIn(getEnv().APP_TIMEZONE);
	const d = (offset: number) => addDays(today, offset);
	const users = {} as Record<Key, UserEntity>;
	for (const u of USERS) {
		users[u.key] = await m.getRepository(UserEntity).save(
			m.getRepository(UserEntity).create({
				email: u.email,
				fullName: u.fullName,
				role: u.role,
				passwordHash,
				annualAllowance: DEFAULT_ANNUAL_ALLOWANCE,
			}),
		);
	}

	const requests: Array<{
		who: Key;
		start: number;
		end: number;
		status: RequestStatus;
		reason?: string;
		comment?: string;
	}> = [
		{ who: "alice", start: 3, end: 7, status: RequestStatus.APPROVED, reason: "Family trip" },
		{ who: "alice", start: 24, end: 26, status: RequestStatus.PENDING, reason: "Long weekend" },
		{ who: "bob", start: 5, end: 6, status: RequestStatus.PENDING, reason: "Moving house" },
		{
			who: "bob",
			start: 10,
			end: 14,
			status: RequestStatus.REJECTED,
			reason: "Ski week",
			comment: "Release week: please pick other dates.",
		},
		{ who: "carla", start: -12, end: -10, status: RequestStatus.APPROVED, reason: "Wedding" },
		{ who: "carla", start: 14, end: 18, status: RequestStatus.APPROVED },
		{ who: "carla", start: 6, end: 6, status: RequestStatus.PENDING, reason: "Doctor appointment" },
		{ who: "david", start: 1, end: 1, status: RequestStatus.PENDING },
		{ who: "david", start: 30, end: 31, status: RequestStatus.CANCELLED },
	];

	for (const r of requests) {
		const reviewed = r.status === RequestStatus.APPROVED || r.status === RequestStatus.REJECTED;
		const saved = await m.getRepository(VacationRequestEntity).save(
			m.getRepository(VacationRequestEntity).create({
				userId: users[r.who].id,
				startDate: d(r.start),
				endDate: d(r.end),
				reason: r.reason ?? null,
				status: r.status,
				reviewerId: reviewed ? users.claire.id : null,
				reviewComment: r.comment ?? null,
				reviewedAt: reviewed ? new Date() : null,
			}),
		);

		const history = m.getRepository(RequestHistoryEntity);
		await history.insert({
			requestId: saved.id,
			actorId: users[r.who].id,
			action: HistoryAction.SUBMITTED,
			fromStatus: null,
			toStatus: RequestStatus.PENDING,
			comment: saved.reason,
		});
		if (r.status !== RequestStatus.PENDING) {
			const action = {
				APPROVED: HistoryAction.APPROVED,
				REJECTED: HistoryAction.REJECTED,
				CANCELLED: HistoryAction.CANCELLED,
			}[r.status];
			await history.insert({
				requestId: saved.id,
				actorId: reviewed ? users.claire.id : users[r.who].id,
				action,
				fromStatus: RequestStatus.PENDING,
				toStatus: r.status,
				comment: r.comment ?? null,
			});
		}

		if (r.status === RequestStatus.PENDING) {
			await m.getRepository(NotificationEntity).insert({
				userId: users.claire.id,
				type: NotificationType.REQUEST_SUBMITTED,
				message: `${users[r.who].fullName} requested time off: ${saved.startDate} → ${saved.endDate}.`,
				requestId: saved.id,
			});
		}
		if (r.status === RequestStatus.REJECTED) {
			await m.getRepository(NotificationEntity).insert({
				userId: users[r.who].id,
				type: NotificationType.REQUEST_REJECTED,
				message: `Claire Dubois rejected your vacation ${saved.startDate} → ${saved.endDate}: "${r.comment}"`,
				requestId: saved.id,
			});
		}
	}
}

export function printDemoUsers(log: (line: string) => void = console.log): void {
	log(`demo users (password: ${DEMO_PASSWORD}):`);
	for (const u of USERS) log(`  ${u.role.padEnd(9)}  ${u.email}`);
}

if (require.main === module) {
	(async () => {
		await loadEnv();
		if (getEnv().NODE_ENV === "production") throw new Error("Refusing to reset data in production.");
		const ds = await createDataSource().initialize();
		try {
			await seed(ds);
			console.log("Seeded demo data.");
			printDemoUsers();
		} finally {
			await ds.destroy();
		}
	})().catch((error) => {
		console.error("Seed failed:", error);
		process.exit(1);
	});
}
