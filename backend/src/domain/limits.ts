/** Product limits shared by DTO validation, entities and the seed (migrations keep their own literals). */
export const DEFAULT_ANNUAL_ALLOWANCE = 25;

export const MAX_TEXT_LENGTH = {
	reason: 500,
	reviewComment: 500,
	notificationMessage: 300,
} as const;
