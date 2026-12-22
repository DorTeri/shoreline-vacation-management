// Mirrors the backend DTOs (backend/src/dto). Kept by hand: the two apps start independently.
export type Role = 'REQUESTER' | 'VALIDATOR'
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
export type HistoryAction = 'SUBMITTED' | 'UPDATED' | 'CANCELLED' | 'APPROVED' | 'REJECTED'
export type IsoDate = string

export interface User {
  id: string
  email: string
  fullName: string
  role: Role
  annualAllowance: number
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
  workingDays: number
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
}

export interface VacationRequestInput {
  startDate: IsoDate
  endDate: IsoDate
  reason?: string | null
}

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
  workingDays: number
  status: RequestStatus
  reason: string | null
  isMine: boolean
}

export interface Balance {
  year: number
  allowance: number
  approvedDays: number
  pendingDays: number
  remainingDays: number
}

export interface AppNotification {
  id: string
  type: string
  message: string
  requestId: string | null
  read: boolean
  createdAt: string
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: { fields?: { field: string; message: string }[] } & Record<string, unknown> }
}
