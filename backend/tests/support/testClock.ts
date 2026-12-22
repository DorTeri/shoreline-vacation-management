import { Clock, IsoDate } from "../../src/domain/dates";

/** "Today" for every test: a Wednesday in mid-March, far from weekends and year boundaries. */
export const TEST_TODAY: IsoDate = "2027-03-10";

let current: IsoDate = TEST_TODAY;

/** The clock injected into the container during tests. Tests move it with setToday(). */
export const testClock: Clock = { today: () => current };

export function setToday(date: IsoDate): void {
	current = date;
}

export function resetToday(): void {
	current = TEST_TODAY;
}
