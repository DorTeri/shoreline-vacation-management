import { FindOptionsWhere, In, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { IsoDate } from "../domain/dates";
import { BLOCKING_STATUSES } from "../domain/enums";
import { VacationRequestEntity } from "./entities";

/**
 * WHERE fragment for "pending or approved requests whose dates touch [from, to]" (inclusive ranges:
 * they overlap when each starts on or before the other ends). Used by the overlap rule, the balance,
 * the team calendar and the conflicts panel, so they can never disagree on what "overlap" means.
 */
export function blockingRequestsOverlapping(from: IsoDate, to: IsoDate): FindOptionsWhere<VacationRequestEntity> {
	return {
		status: In(BLOCKING_STATUSES),
		startDate: LessThanOrEqual(to),
		endDate: MoreThanOrEqual(from),
	};
}
