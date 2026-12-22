/** Product limits shared by DTO validation, entities and the seed (migrations keep their own literals). */
export const DEFAULT_ANNUAL_ALLOWANCE = 25;
/** Technical bound for a custom allowance: a year has no more days than this. */
export const MAX_ANNUAL_ALLOWANCE = 365;

/** bcrypt only reads the first 72 bytes of a password, so longer ones are refused rather than truncated. */
export const PASSWORD_LENGTH = { min: 8, max: 72 } as const;

export const MAX_TEXT_LENGTH = {
	reason: 500,
	reviewComment: 500,
	notificationMessage: 300,
	fullName: 120,
	email: 255,
} as const;
