import { Between, DataSource, EntityManager } from "typeorm";
import { HolidayYearEntity, PublicHolidayEntity } from "../database/entities";
import { IsoDate } from "../domain/dates";
import { HolidayCalendar, PublicHoliday } from "../domain/holidays";
import { FetchLike, fetchHolidayYear, HolidayProviderError } from "./holidayProvider";

export type HolidaySyncResult =
	| { year: number; status: "synced"; holidayCount: number; changed: boolean }
	/** The provider publishes nothing for that year. Holidays already stored for it, if any, are kept. */
	| { year: number; status: "not_covered"; keptCount: number }
	/** Network error, timeout or invalid answer. The year's stored holidays, if any, are kept as they were. */
	| { year: number; status: "failed"; keptCount: number; reason: string };

/** Serializes concurrent syncs (two backends starting at once) without blocking anything else. */
const SYNC_LOCK = "SELECT pg_advisory_xact_lock(hashtext('public_holidays_sync'))";

/** Feature "public holidays": reads the synchronized holidays and imports them from the official API. */
export class HolidayService {
	constructor(
		private readonly ds: DataSource,
		private readonly fetchImpl?: FetchLike,
	) {}

	/** The holidays of every year the range touches, and which of those years are synchronized. */
	async calendar(from: IsoDate, to: IsoDate, m: EntityManager = this.ds.manager): Promise<HolidayCalendar> {
		const firstYear = Number(from.slice(0, 4));
		const lastYear = Number(to.slice(0, 4));
		// Years first, holidays second. A year row is written in the same transaction as its holidays
		// (replaceYear), so once this read sees a year as synced, that import has committed and the next
		// statement sees all its holidays. The other order could see a first import half-done, between the
		// two statements: "synced" with no holidays, which would count holidays as working days.
		const years = await m.getRepository(HolidayYearEntity).find({
			where: { year: Between(firstYear, lastYear) },
			select: { year: true },
		});
		const holidays = await m.getRepository(PublicHolidayEntity).find({
			where: { date: Between(`${firstYear}-01-01`, `${lastYear}-12-31`) },
		});
		return new HolidayCalendar(holidays, new Set(years.map((y) => y.year)));
	}

	/** One calendar covering a list of requests (one query pair, whatever the list length). */
	async calendarFor(
		ranges: ReadonlyArray<{ startDate: IsoDate; endDate: IsoDate }>,
		m: EntityManager = this.ds.manager,
	): Promise<HolidayCalendar> {
		if (ranges.length === 0) return new HolidayCalendar([], new Set());
		const from = ranges.reduce((min, r) => (r.startDate < min ? r.startDate : min), ranges[0].startDate);
		const to = ranges.reduce((max, r) => (r.endDate > max ? r.endDate : max), ranges[0].endDate);
		return this.calendar(from, to, m);
	}

	/**
	 * Imports each year from the official API. A year is replaced as a whole, in one transaction, and only
	 * with a validated answer: a failure leaves that year exactly as it was. Running it twice changes nothing.
	 */
	async sync(years: number[], fetchImpl: FetchLike | undefined = this.fetchImpl): Promise<HolidaySyncResult[]> {
		const unique = [...new Set(years)].sort((a, b) => a - b);
		// Fetch every year at once, so a slow provider costs one timeout, not one per year.
		const answers = await Promise.allSettled(unique.map((year) => fetchHolidayYear(year, fetchImpl)));
		const results: HolidaySyncResult[] = [];
		for (const [i, year] of unique.entries()) {
			const answer = answers[i];
			if (answer.status === "rejected") {
				const reason =
					answer.reason instanceof HolidayProviderError ? answer.reason.message : String(answer.reason);
				results.push({ year, status: "failed", keptCount: await this.storedCount(year), reason });
			} else if (answer.value.kind === "not_covered") {
				results.push({ year, status: "not_covered", keptCount: await this.storedCount(year) });
			} else {
				results.push(await this.replaceYear(year, answer.value.holidays));
			}
		}
		return results;
	}

	/** Years already synchronized, oldest first. */
	async syncedYears(): Promise<number[]> {
		const rows = await this.ds.getRepository(HolidayYearEntity).find({ order: { year: "ASC" } });
		return rows.map((r) => r.year);
	}

	private async replaceYear(year: number, holidays: PublicHoliday[]): Promise<HolidaySyncResult> {
		return this.ds.transaction(async (m) => {
			await m.query(SYNC_LOCK);
			const range = Between(`${year}-01-01`, `${year}-12-31`);
			const repo = m.getRepository(PublicHolidayEntity);
			const before = await repo.find({ where: { date: range }, order: { date: "ASC" } });
			const changed =
				before.length !== holidays.length ||
				before.some((h, i) => h.date !== holidays[i].date || h.name !== holidays[i].name);
			if (changed) {
				await repo.delete({ date: range });
				await repo.insert(holidays);
			}
			await m
				.getRepository(HolidayYearEntity)
				.upsert({ year, holidayCount: holidays.length, syncedAt: new Date() }, ["year"]);
			return { year, status: "synced" as const, holidayCount: holidays.length, changed };
		});
	}

	private storedCount(year: number): Promise<number> {
		return this.ds.getRepository(PublicHolidayEntity).countBy({ date: Between(`${year}-01-01`, `${year}-12-31`) });
	}
}
