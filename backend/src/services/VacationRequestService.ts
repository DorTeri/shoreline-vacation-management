import { DataSource, EntityManager, FindOptionsWhere, Not } from "typeorm";
import { RequestHistoryEntity, UserEntity, VacationRequestEntity } from "../database/entities";
import { blockingRequestsOverlapping } from "../database/queries";
import { AuthUser } from "../domain/authUser";
import { calendarDays, Clock, weekdays } from "../domain/dates";
import { RequestStatus, Role } from "../domain/enums";
import { AuthenticationError, BusinessRuleError, ErrorCode, NotFoundError } from "../domain/errors";
import {
	assertCanReview,
	assertCanSeeTeamRequests,
	assertCanSubmit,
	assertEditableByOwner,
	assertNoOverlap,
	assertNotStarted,
	assertRejectionComment,
	assertReviewable,
	assertValidNewDates,
	assertValidRange,
	assertWithinBalance,
} from "../domain/vacationRules";
import {
	ListRequestsQuery,
	MyRequestsQuery,
	PreviewQuery,
	RequestFilters,
	VacationDaysPreviewDto,
	VacationRequestInput,
} from "../dto/vacationRequest.dto";
import { EventBus, VacationEventType } from "../events/domainEvents";
import { BalanceService } from "./BalanceService";
import { HolidayService } from "./HolidayService";

export const EXPORT_LIMIT = 5000;

/** A rejection always carries its (required) comment; an approval may not. */
type ReviewDecision =
	| { status: typeof RequestStatus.APPROVED; comment: string | null }
	| { status: typeof RequestStatus.REJECTED; comment: string };

/**
 * Vacation request use cases. Each write runs in one transaction that first locks the owner's
 * user row: two concurrent submissions of the same user are serialized, so the overlap and
 * balance checks cannot both pass on stale data (the DB exclusion constraint is the last guard).
 */
/** Sort key for "status": pending, approved, rejected, cancelled. */
const STATUS_RANK_SQL = `CASE r.status WHEN '${RequestStatus.PENDING}' THEN 0 WHEN '${RequestStatus.APPROVED}' THEN 1 WHEN '${RequestStatus.REJECTED}' THEN 2 ELSE 3 END`;

export class VacationRequestService {
	constructor(
		private readonly ds: DataSource,
		private readonly bus: EventBus,
		private readonly clock: Clock,
		private readonly balance: BalanceService,
		private readonly holidays: HolidayService,
	) {}

	// ---------- Requester ----------

	async create(actor: AuthUser, input: VacationRequestInput): Promise<VacationRequestEntity> {
		assertCanSubmit(actor.role);
		assertValidNewDates(input.startDate, input.endDate, this.clock.today());

		const id = await this.ds.transaction(async (m) => {
			const owner = await this.lockUser(m, actor.id);
			await this.assertDatesAvailable(m, owner, input);

			const repo = m.getRepository(VacationRequestEntity);
			const request = await repo.save(
				repo.create({
					userId: actor.id,
					startDate: input.startDate,
					endDate: input.endDate,
					reason: input.reason,
					status: RequestStatus.PENDING,
				}),
			);
			await this.bus.publish({ type: VacationEventType.SUBMITTED, request, actor }, m);
			return request.id;
		});
		return this.getEntity(id);
	}

	async update(actor: AuthUser, id: string, input: VacationRequestInput): Promise<VacationRequestEntity> {
		assertCanSubmit(actor.role);
		await this.ds.transaction(async (m) => {
			const owner = await this.lockUser(m, actor.id);
			const request = await this.findOwned(m, actor, id);
			assertEditableByOwner(request.status);
			assertNotStarted(request.startDate, this.clock.today());
			assertValidNewDates(input.startDate, input.endDate, this.clock.today());
			await this.assertDatesAvailable(m, owner, input, request.id);

			const previous = { startDate: request.startDate, endDate: request.endDate, reason: request.reason };
			request.startDate = input.startDate;
			request.endDate = input.endDate;
			request.reason = input.reason;
			await m.getRepository(VacationRequestEntity).save(request);
			await this.bus.publish({ type: VacationEventType.UPDATED, request, actor, previous }, m);
		});
		return this.getEntity(id);
	}

	async cancel(actor: AuthUser, id: string): Promise<VacationRequestEntity> {
		assertCanSubmit(actor.role);
		await this.ds.transaction(async (m) => {
			await this.lockUser(m, actor.id);
			const request = await this.findOwned(m, actor, id);
			assertEditableByOwner(request.status);
			request.status = RequestStatus.CANCELLED;
			await m.getRepository(VacationRequestEntity).save(request);
			await this.bus.publish({ type: VacationEventType.CANCELLED, request, actor }, m);
		});
		return this.getEntity(id);
	}

	/**
	 * Feature "public holidays": the breakdown the request form shows (calendar days, weekends, holidays,
	 * days deducted, what is left), computed exactly as a create or edit would. Nothing is saved.
	 */
	async preview(actor: AuthUser, query: PreviewQuery): Promise<VacationDaysPreviewDto> {
		assertCanSubmit(actor.role);
		const { startDate, endDate } = query;
		assertValidRange(startDate, endDate);
		const calendar = await this.holidays.calendar(startDate, endDate);
		const requestedByYear = calendar.workingDaysByYear(startDate, endDate);

		const owner = await this.ds.getRepository(UserEntity).findOneBy({ id: actor.id });
		if (!owner) throw new NotFoundError("User");
		const firstYear = Number(startDate.slice(0, 4));
		const lastYear = Number(endDate.slice(0, 4));
		const usage = await this.balance.usage(this.ds.manager, actor.id, firstYear, lastYear, query.excludeId);

		const total = calendarDays(startDate, endDate);
		const years = [];
		for (let year = firstYear; year <= lastYear; year++) {
			const usedDays = usage.total.get(year) ?? 0;
			const deductedDays = requestedByYear.get(year) ?? 0;
			years.push({
				year,
				allowance: owner.annualAllowance,
				usedDays,
				deductedDays,
				remainingAfter: owner.annualAllowance - usedDays - deductedDays,
			});
		}
		return {
			startDate,
			endDate,
			calendarDays: total,
			weekendDays: total - weekdays(startDate, endDate),
			holidays: calendar.weekdayHolidaysBetween(startDate, endDate),
			deductedDays: [...requestedByYear.values()].reduce((sum, d) => sum + d, 0),
			years,
		};
	}

	async listMine(actor: AuthUser, query: MyRequestsQuery): Promise<VacationRequestEntity[]> {
		return this.ds.getRepository(VacationRequestEntity).find({
			where: { userId: actor.id, ...(query.status ? { status: query.status } : {}) },
			relations: { user: true, reviewer: true },
			order: { startDate: "DESC", createdAt: "DESC", id: "DESC" },
		});
	}

	// ---------- Validator ----------

	async approve(actor: AuthUser, id: string, comment: string | null): Promise<VacationRequestEntity> {
		assertCanReview(actor.role);
		return this.review(actor, id, { status: RequestStatus.APPROVED, comment: comment?.trim() || null });
	}

	async reject(actor: AuthUser, id: string, comment: string | null): Promise<VacationRequestEntity> {
		assertCanReview(actor.role);
		return this.review(actor, id, { status: RequestStatus.REJECTED, comment: assertRejectionComment(comment) });
	}

	async list(actor: AuthUser, query: ListRequestsQuery): Promise<{ items: VacationRequestEntity[]; total: number }> {
		assertCanSeeTeamRequests(actor.role);
		const direction = query.order === "asc" ? "ASC" : "DESC";
		const qb = this.ds
			.getRepository(VacationRequestEntity)
			.createQueryBuilder("r")
			.leftJoinAndSelect("r.user", "u")
			.leftJoinAndSelect("r.reviewer", "rv")
			.where(this.filtersToWhere(query));
		switch (query.sort) {
			case "employee":
				qb.orderBy("lower(u.full_name)", direction).addOrderBy("r.startDate", "ASC");
				break;
			case "startDate":
				qb.orderBy("r.startDate", direction).addOrderBy("r.endDate", direction);
				break;
			case "status":
				// Workflow order, not alphabetical: what still needs a decision comes first.
				qb.addSelect(STATUS_RANK_SQL, "status_rank")
					.orderBy("status_rank", direction)
					.addOrderBy("r.startDate", "ASC");
				break;
			default:
				qb.orderBy("r.createdAt", direction);
		}
		// `id` breaks ties: rows created in one transaction share a timestamp, and pages must not overlap.
		// Both joins are many-to-one (one row per request), so a plain OFFSET/LIMIT pages correctly.
		const [items, total] = await qb
			.addOrderBy("r.id", direction)
			.offset((query.page - 1) * query.pageSize)
			.limit(query.pageSize)
			.getManyAndCount();
		return { items, total };
	}

	/** Feature "CSV export": same filters as the list, no pagination. Too many rows is an error, never a silent cut. */
	async listForExport(actor: AuthUser, filters: RequestFilters): Promise<VacationRequestEntity[]> {
		assertCanSeeTeamRequests(actor.role);
		const rows = await this.ds.getRepository(VacationRequestEntity).find({
			where: this.filtersToWhere(filters),
			relations: { user: true, reviewer: true },
			order: { startDate: "ASC", id: "ASC" },
			take: EXPORT_LIMIT + 1,
		});
		if (rows.length > EXPORT_LIMIT) {
			throw new BusinessRuleError(
				ErrorCode.EXPORT_TOO_LARGE,
				`The export is limited to ${EXPORT_LIMIT} requests. Narrow it with the status or employee filter.`,
				{ limit: EXPORT_LIMIT },
			);
		}
		return rows;
	}

	/** Feature "team conflicts": colleagues who are off (pending or approved) during the same dates. */
	async findConflicts(actor: AuthUser, id: string): Promise<VacationRequestEntity[]> {
		assertCanSeeTeamRequests(actor.role);
		const request = await this.getEntity(id);
		return this.ds.getRepository(VacationRequestEntity).find({
			where: { ...blockingRequestsOverlapping(request.startDate, request.endDate), userId: Not(request.userId) },
			relations: { user: true },
			order: { startDate: "ASC" },
		});
	}

	// ---------- Shared ----------

	/** Owner or validator only. A requester asking for someone else's request gets 404, not 403. */
	async getDetail(
		actor: AuthUser,
		id: string,
	): Promise<{ request: VacationRequestEntity; history: RequestHistoryEntity[] }> {
		const request = await this.getEntity(id);
		if (actor.role !== Role.VALIDATOR && request.userId !== actor.id) {
			throw new NotFoundError("Vacation request");
		}
		const history = await this.ds.getRepository(RequestHistoryEntity).find({
			where: { requestId: id },
			relations: { actor: true },
			order: { createdAt: "ASC" },
		});
		return { request, history };
	}

	// ---------- Internals ----------

	private async review(actor: AuthUser, id: string, decision: ReviewDecision): Promise<VacationRequestEntity> {
		await this.ds.transaction(async (m) => {
			// Row lock: if two validators act at once, the second waits, then sees a non-pending request (409).
			const request = await m
				.getRepository(VacationRequestEntity)
				.findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
			if (!request) throw new NotFoundError("Vacation request");
			assertReviewable(request.status);

			request.status = decision.status;
			request.reviewerId = actor.id;
			request.reviewComment = decision.comment;
			request.reviewedAt = new Date();
			await m.getRepository(VacationRequestEntity).save(request);

			if (decision.status === RequestStatus.APPROVED) {
				await this.bus.publish(
					{ type: VacationEventType.APPROVED, request, actor, comment: decision.comment },
					m,
				);
			} else {
				await this.bus.publish(
					{ type: VacationEventType.REJECTED, request, actor, comment: decision.comment },
					m,
				);
			}
		});
		return this.getEntity(id);
	}

	/** Rule 2 (no overlap) and the balance feature, for a create or an edit (`excludeId`). */
	private async assertDatesAvailable(
		m: EntityManager,
		owner: UserEntity,
		input: VacationRequestInput,
		excludeId?: string,
	): Promise<void> {
		const overlapping = await m.getRepository(VacationRequestEntity).find({
			where: {
				...blockingRequestsOverlapping(input.startDate, input.endDate),
				userId: owner.id,
				...(excludeId ? { id: Not(excludeId) } : {}),
			},
			order: { startDate: "ASC" },
		});
		assertNoOverlap(overlapping);

		// Weekends and public holidays are not deducted. Without the holidays of a year it touches,
		// the request is refused (503) rather than charged a guessed number of days.
		const calendar = await this.holidays.calendar(input.startDate, input.endDate, m);
		const requestedByYear = calendar.workingDaysByYear(input.startDate, input.endDate);
		const firstYear = Number(input.startDate.slice(0, 4));
		const lastYear = Number(input.endDate.slice(0, 4));
		const usage = await this.balance.usage(m, owner.id, firstYear, lastYear, excludeId);
		assertWithinBalance({ allowance: owner.annualAllowance, requestedByYear, usedByYear: usage.total });
	}

	/**
	 * Serializes everything that changes one employee's requests or allowance (create, edit, cancel, allowance
	 * change, deactivation): they all take this lock first. FOR NO KEY UPDATE, not FOR UPDATE: inserting a
	 * notification or history row that references this user takes FOR KEY SHARE on it, which FOR UPDATE would
	 * block. A review holding the request row lock would then wait for a cancel holding this one, while the
	 * cancel waits for the request row: a deadlock. FOR NO KEY UPDATE still conflicts with itself.
	 */
	private async lockUser(m: EntityManager, userId: string): Promise<UserEntity> {
		const user = await m
			.getRepository(UserEntity)
			.findOne({ where: { id: userId }, lock: { mode: "for_no_key_update" } });
		if (!user) throw new NotFoundError("User");
		// Checked again under the lock: a deactivation can commit between authentication and this write.
		if (!user.isActive) {
			throw new AuthenticationError(ErrorCode.UNAUTHENTICATED, "This account has been deactivated.");
		}
		return user;
	}

	private async findOwned(m: EntityManager, actor: AuthUser, id: string): Promise<VacationRequestEntity> {
		const request = await m
			.getRepository(VacationRequestEntity)
			.findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
		if (!request || request.userId !== actor.id) throw new NotFoundError("Vacation request");
		return request;
	}

	private async getEntity(id: string): Promise<VacationRequestEntity> {
		const request = await this.ds
			.getRepository(VacationRequestEntity)
			.findOne({ where: { id }, relations: { user: true, reviewer: true } });
		if (!request) throw new NotFoundError("Vacation request");
		return request;
	}

	private filtersToWhere(filters: RequestFilters): FindOptionsWhere<VacationRequestEntity> {
		return {
			...(filters.status ? { status: filters.status } : {}),
			...(filters.userId ? { userId: filters.userId } : {}),
		};
	}
}
