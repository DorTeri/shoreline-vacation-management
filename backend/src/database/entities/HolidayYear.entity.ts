import { Column, Entity, PrimaryColumn } from "typeorm";

/**
 * A year whose public holidays were imported. A year missing here is "unknown", which is not the
 * same as "no holidays": calculations that need it refuse instead of guessing.
 */
@Entity({ name: "public_holiday_years" })
export class HolidayYearEntity {
	@PrimaryColumn({ type: "int" })
	year!: number;

	@Column({ name: "holiday_count", type: "int" })
	holidayCount!: number;

	@Column({ name: "synced_at", type: "timestamptz" })
	syncedAt!: Date;
}
