// Mirrors the backend DTOs and domain constants (backend/src/dto, backend/src/domain).
// Kept by hand: the two apps install and start independently.

export const Role = {
  REQUESTER: 'REQUESTER',
  VALIDATOR: 'VALIDATOR',
} as const
export type Role = (typeof Role)[keyof typeof Role]

export const RequestStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const
export type RequestStatus = (typeof RequestStatus)[keyof typeof RequestStatus]

export const HistoryAction = {
  SUBMITTED: 'SUBMITTED',
  UPDATED: 'UPDATED',
  CANCELLED: 'CANCELLED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const
export type HistoryAction = (typeof HistoryAction)[keyof typeof HistoryAction]

export const NotificationType = {
  REQUEST_SUBMITTED: 'REQUEST_SUBMITTED',
  REQUEST_UPDATED: 'REQUEST_UPDATED',
  REQUEST_CANCELLED: 'REQUEST_CANCELLED',
  REQUEST_APPROVED: 'REQUEST_APPROVED',
  REQUEST_REJECTED: 'REQUEST_REJECTED',
} as const
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType]

/** Error codes sent by the API, plus two the client produces itself (NETWORK, UNKNOWN). */
export const ErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_INACTIVE: 'ACCOUNT_INACTIVE',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  END_BEFORE_START: 'END_BEFORE_START',
  START_IN_PAST: 'START_IN_PAST',
  OVERLAPPING_REQUEST: 'OVERLAPPING_REQUEST',
  NOT_PENDING: 'NOT_PENDING',
  REJECTION_COMMENT_REQUIRED: 'REJECTION_COMMENT_REQUIRED',
  INSUFFICIENT_BALANCE: 'INSUFFICIENT_BALANCE',
  RANGE_TOO_LARGE: 'RANGE_TOO_LARGE',
  EXPORT_TOO_LARGE: 'EXPORT_TOO_LARGE',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  ALLOWANCE_BELOW_RESERVED: 'ALLOWANCE_BELOW_RESERVED',
  PENDING_REQUESTS_EXIST: 'PENDING_REQUESTS_EXIST',
  HOLIDAYS_UNAVAILABLE: 'HOLIDAYS_UNAVAILABLE',
  CONCURRENT_UPDATE: 'CONCURRENT_UPDATE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  NETWORK: 'NETWORK',
  UNKNOWN: 'UNKNOWN',
} as const
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode]

/** Same limit as the backend for a request reason and a review comment. */
export const REASON_MAX_LENGTH = 500
export const COMMENT_MAX_LENGTH = 500

/** Same limits as the backend for employee accounts (backend/src/domain/limits.ts). */
export const DEFAULT_ANNUAL_ALLOWANCE = 25
export const MAX_ANNUAL_ALLOWANCE = 365
export const FULL_NAME_MAX_LENGTH = 120
export const PASSWORD_MIN_LENGTH = 8

export type IsoDate = string

export interface User {
  id: string
  email: string
  fullName: string
  role: Role
  annualAllowance: number
}

/** A requester account, as the employee management page sees it. */
export interface Employee {
  id: string
  email: string
  fullName: string
  annualAllowance: number
  isActive: boolean
  createdAt: string
}

export interface EmployeeInput {
  fullName: string
  email: string
  annualAllowance: number
}

export interface NewEmployeeInput extends EmployeeInput {
  password: string
}

export interface LoginResponse {
  token: string
  expiresIn: string
  user: User
}

export interface UserRef {
  id: string
  fullName: string
  email: string
}

export interface VacationRequest {
  id: string
  user: UserRef | null
  startDate: IsoDate
  endDate: IsoDate
  days: number
  /** Days deducted (weekends and public holidays left out); null while a year it touches has no holiday data. */
  workingDays: number | null
  reason: string | null
  status: RequestStatus
  reviewer: UserRef | null
  reviewComment: string | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface HistoryEntry {
  id: string
  action: HistoryAction
  fromStatus: RequestStatus | null
  toStatus: RequestStatus
  comment: string | null
  actor: UserRef | null
  createdAt: string
}

export interface VacationRequestDetail extends VacationRequest {
  history: HistoryEntry[]
  /** Public holidays on weekdays inside the request: days it does not deduct. */
  holidays: PublicHoliday[]
}

/** A public holiday of metropolitan France (official name, in French). */
export interface PublicHoliday {
  date: IsoDate
  name: string
}

/** GET /requests/preview: what a date range would deduct, computed by the server like a submission. */
export interface VacationDaysPreview {
  startDate: IsoDate
  endDate: IsoDate
  calendarDays: number
  weekendDays: number
  holidays: PublicHoliday[]
  deductedDays: number
  years: Array<{ year: number; allowance: number; usedDays: number; deductedDays: number; remainingAfter: number }>
}

export interface VacationRequestInput {
  startDate: IsoDate
  endDate: IsoDate
  reason?: string | null
}

export type ReviewDecision = 'approve' | 'reject'

export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface RequestFilters {
  status?: RequestStatus
  userId?: string
}

/** Columns the review list can be sorted by (mirrors REQUEST_SORT_FIELDS in the backend DTO). */
export const REQUEST_SORT_FIELDS = ['createdAt', 'startDate', 'employee', 'status'] as const
export type RequestSortField = (typeof REQUEST_SORT_FIELDS)[number]
export type SortOrder = 'asc' | 'desc'
export interface RequestSort {
  sort: RequestSortField
  order: SortOrder
}

export interface Conflict {
  id: string
  user: UserRef | null
  startDate: IsoDate
  endDate: IsoDate
  status: RequestStatus
}

export interface CalendarEntry {
  id: string
  userId: string
  userName: string
  startDate: IsoDate
  endDate: IsoDate
  days: number
  workingDays: number | null
  status: RequestStatus
  reason: string | null
  isMine: boolean
}

export interface CalendarResponse {
  from: IsoDate
  to: IsoDate
  entries: CalendarEntry[]
  /** Every public holiday in the range, weekends included. */
  holidays: PublicHoliday[]
  /** Years of the range whose holidays are not imported yet. */
  missingHolidayYears: number[]
}

export interface Balance {
  year: number
  allowance: number
  approvedDays: number
  pendingDays: number
  remainingDays: number
  /** The same days per month (index 0 = January). */
  months: MonthUsage[]
}

export interface AppNotification {
  id: string
  type: NotificationType
  message: string
  requestId: string | null
  read: boolean
  createdAt: string
}

export interface NotificationList {
  items: AppNotification[]
  unreadCount: number
}

export interface FieldError {
  field: string
  message: string
}

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; details?: { fields?: FieldError[] } & Record<string, unknown> }
}

/** Validator overview (GET /stats/overview). */
export interface MonthUsage {
  month: number
  approvedDays: number
  pendingDays: number
}

export interface PersonUsage {
  userId: string
  fullName: string
  allowance: number
  approvedDays: number
  pendingDays: number
  remainingDays: number
}

export interface Overview {
  year: number
  today: IsoDate
  pendingCount: number
  oldestPendingSubmittedAt: string | null
  offToday: { userId: string; userName: string; endDate: IsoDate }[]
  months: MonthUsage[]
  people: PersonUsage[]
}
