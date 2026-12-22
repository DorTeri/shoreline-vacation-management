import { DataSource } from "typeorm";
import { getEnv } from "./config/env";
import { getDataSource } from "./database/data-source";
import { Clock, systemClock } from "./domain/dates";
import { registerAuditSubscriber } from "./events/auditSubscriber";
import { EventBus } from "./events/domainEvents";
import { registerNotificationSubscriber } from "./events/notificationSubscriber";
import { AuthService } from "./services/AuthService";
import { BalanceService } from "./services/BalanceService";
import { CalendarService } from "./services/CalendarService";
import { EmployeeService } from "./services/EmployeeService";
import { HolidayService } from "./services/HolidayService";
import { NotificationService } from "./services/NotificationService";
import { StatsService } from "./services/StatsService";
import { UserService } from "./services/UserService";
import { VacationRequestService } from "./services/VacationRequestService";

/** Composition root: the only place that knows how services are wired (manual DI, no framework). */
export interface Container {
	auth: AuthService;
	requests: VacationRequestService;
	balance: BalanceService;
	calendar: CalendarService;
	notifications: NotificationService;
	users: UserService;
	employees: EmployeeService;
	stats: StatsService;
	holidays: HolidayService;
}

export function buildContainer(deps: { dataSource: DataSource; clock?: Clock; holidays?: HolidayService }): Container {
	const env = getEnv();
	const clock = deps.clock ?? systemClock(env.APP_TIMEZONE);
	const ds = deps.dataSource;

	const holidays = deps.holidays ?? new HolidayService(ds);
	const bus = new EventBus();
	registerAuditSubscriber(bus);
	registerNotificationSubscriber(bus, holidays);

	const balance = new BalanceService(ds, clock, holidays);
	return {
		auth: new AuthService(ds, env),
		requests: new VacationRequestService(ds, bus, clock, balance, holidays),
		balance,
		calendar: new CalendarService(ds, holidays),
		notifications: new NotificationService(ds),
		users: new UserService(ds),
		employees: new EmployeeService(ds, clock, balance),
		stats: new StatsService(ds, clock, holidays),
		holidays,
	};
}

let containerPromise: Promise<Container> | undefined;

/** Lazily built once per process (once per warm Lambda container). */
export function getContainer(): Promise<Container> {
	containerPromise ??= getDataSource()
		.then((dataSource) => buildContainer({ dataSource }))
		.catch((error) => {
			containerPromise = undefined;
			throw error;
		});
	return containerPromise;
}

/** Test hook: replace the container (e.g. with a fixed clock). */
export function setContainer(container: Container | undefined): void {
	containerPromise = container ? Promise.resolve(container) : undefined;
}
