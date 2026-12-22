import { RequestStatus } from '@/types/api'

/** One place for status labels and colours, shared by badges, tables and the calendar. */
export const STATUS_META: Record<
  RequestStatus,
  { label: string; badge: string; chip: string; dot: string; bar: string }
> = {
  // Waiting: amber and dashed, "not decided yet".
  PENDING: {
    label: 'Pending',
    badge: 'bg-amber-50 text-amber-800 border-amber-500 border-dashed',
    chip: 'bg-amber-50 text-amber-900 border border-dashed border-amber-500 hover:bg-amber-100',
    dot: 'bg-amber-500',
    bar: 'bg-amber-50 border-[1.5px] border-dashed border-amber-600 text-amber-900',
  },
  // Decided yes: the brand teal, solid.
  APPROVED: {
    label: 'Approved',
    badge: 'bg-teal-700 text-white border-teal-700',
    chip: 'bg-teal-700 text-white border border-teal-800 hover:bg-teal-800',
    dot: 'bg-teal-700',
    bar: 'bg-teal-700 text-white',
  },
  REJECTED: {
    label: 'Rejected',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    chip: 'bg-rose-50 text-rose-900 border border-rose-300',
    dot: 'bg-rose-600',
    bar: 'bg-rose-50 text-rose-900',
  },
  CANCELLED: {
    label: 'Cancelled',
    badge: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    chip: 'bg-zinc-50 text-zinc-500 border border-zinc-200 line-through',
    dot: 'bg-zinc-400',
    bar: 'bg-zinc-100 text-zinc-500',
  },
}

export const STATUSES = Object.values(RequestStatus)

/** A status filter in the UI: one status, or every status. */
export const ALL = 'ALL'
export type StatusFilter = typeof ALL | RequestStatus

export const isRequestStatus = (value: unknown): value is RequestStatus =>
  typeof value === 'string' && (STATUSES as string[]).includes(value)
