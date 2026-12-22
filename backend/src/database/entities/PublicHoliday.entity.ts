import { Column, Entity, PrimaryColumn } from "typeorm";

/** Feature "public holidays": one row per holiday of the configured zone (see HOLIDAY_ZONE). */
@Entity({ name: "public_holidays" })
export class PublicHolidayEntity {
	/** The date is the key: a day is a holiday once, which also rules out duplicates. */
	@PrimaryColumn({ type: "date" })
	date!: string;

	@Column({ type: "varchar", length: 100 })
	name!: string;
}
