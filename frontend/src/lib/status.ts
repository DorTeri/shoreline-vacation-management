import { RequestStatus } from '@/types/api'

/** One place for status labels and colours, shared by badges, tables and the calendar. */
export const STATUS_META: Record<RequestStatus, { label: string; badge: string; chip: string; dot: string }> = {
  PENDING: {
    label: 'Pending',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    chip: 'bg-amber-50 text-amber-900 border border-dashed border-amber-400 hover:bg-amber-100',
    dot: 'bg-amber-400',
  },
  APPROVED: {
    label: 'Approved',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    chip: 'bg-emerald-600 text-white border border-emerald-700 hover:bg-emerald-700',
    dot: 'bg-emerald-600',
  },
  REJECTED: {
    label: 'Rejected',
    badge: 'bg-red-100 text-red-800 border-red-200',
    chip: 'bg-red-50 text-red-900 border border-red-300',
    dot: 'bg-red-500',
  },
  CANCELLED: {
    label: 'Cancelled',
    badge: 'bg-neutral-100 text-neutral-600 border-neutral-200',
    chip: 'bg-neutral-50 text-neutral-500 border border-neutral-200 line-through',
    dot: 'bg-neutral-400',
  },
}

export const STATUSES = Object.values(RequestStatus)

/** A status filter in the UI: one status, or every status. */
export const ALL = 'ALL'
export type StatusFilter = typeof ALL | RequestStatus

export const isRequestStatus = (value: unknown): value is RequestStatus =>
  typeof value === 'string' && (STATUSES as string[]).includes(value)
