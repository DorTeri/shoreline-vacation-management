export const Role = {
	REQUESTER: "REQUESTER",
	VALIDATOR: "VALIDATOR",
} as const;
export type Role = (typeof Role)[keyof typeof Role];
export const ROLES = Object.values(Role) as [Role, ...Role[]];

export const RequestStatus = {
	PENDING: "PENDING",
	APPROVED: "APPROVED",
	REJECTED: "REJECTED",
	CANCELLED: "CANCELLED",
} as const;
export type RequestStatus = (typeof RequestStatus)[keyof typeof RequestStatus];
export const REQUEST_STATUSES = Object.values(RequestStatus) as [RequestStatus, ...RequestStatus[]];

/** Statuses that occupy dates: they block overlaps, consume balance and show on the calendar. */
export const BLOCKING_STATUSES = [
	RequestStatus.PENDING,
	RequestStatus.APPROVED,
] as const satisfies readonly RequestStatus[];

export const HistoryAction = {
	SUBMITTED: "SUBMITTED",
	UPDATED: "UPDATED",
	CANCELLED: "CANCELLED",
	APPROVED: "APPROVED",
	REJECTED: "REJECTED",
} as const;
export type HistoryAction = (typeof HistoryAction)[keyof typeof HistoryAction];

export const NotificationType = {
	REQUEST_SUBMITTED: "REQUEST_SUBMITTED",
	REQUEST_UPDATED: "REQUEST_UPDATED",
	REQUEST_CANCELLED: "REQUEST_CANCELLED",
	REQUEST_APPROVED: "REQUEST_APPROVED",
	REQUEST_REJECTED: "REQUEST_REJECTED",
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];
