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
}

export function buildContainer(deps: { dataSource: DataSource; clock?: Clock }): Container {
	const env = getEnv();
	const clock = deps.clock ?? systemClock(env.APP_TIMEZONE);
	const ds = deps.dataSource;

	const bus = new EventBus();
	registerAuditSubscriber(bus);
	registerNotificationSubscriber(bus);

	const balance = new BalanceService(ds, clock);
	return {
		auth: new AuthService(ds, env),
		requests: new VacationRequestService(ds, bus, clock, balance),
		balance,
		calendar: new CalendarService(ds),
		notifications: new NotificationService(ds),
		users: new UserService(ds),
		employees: new EmployeeService(ds, clock, balance),
		stats: new StatsService(ds, clock),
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
