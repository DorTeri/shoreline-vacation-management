import {
  REQUEST_SORT_FIELDS,
  RequestStatus,
  type RequestSort,
  type RequestSortField,
  type SortOrder,
  type VacationRequest,
} from '@/types/api'

/** Newest submitted first: the order the lists had before sorting existed. */
export const DEFAULT_SORT: RequestSort = { sort: 'createdAt', order: 'desc' }

/** First click on a column: names, dates and the workflow read top-down; "submitted" shows the newest first. */
const FIRST_ORDER: Record<RequestSortField, SortOrder> = {
  createdAt: 'desc',
  startDate: 'asc',
  employee: 'asc',
  status: 'asc',
}

export const isSortField = (value: unknown): value is RequestSortField =>
  (REQUEST_SORT_FIELDS as readonly unknown[]).includes(value)

/** Clicking the active column flips its direction; clicking another column starts it in its natural order. */
export function nextSort(current: RequestSort, field: RequestSortField): RequestSort {
  return current.sort === field
    ? { sort: field, order: current.order === 'asc' ? 'desc' : 'asc' }
    : { sort: field, order: FIRST_ORDER[field] }
}

/** Workflow order, the same as the server's: what still needs a decision comes first. */
export const STATUS_RANK: Record<RequestStatus, number> = {
  [RequestStatus.PENDING]: 0,
  [RequestStatus.APPROVED]: 1,
  [RequestStatus.REJECTED]: 2,
  [RequestStatus.CANCELLED]: 3,
}

/** Sorts a list held in the browser (My requests has no paging), with the same rules as the server. */
export function sortRequests(list: readonly VacationRequest[], { sort, order }: RequestSort): VacationRequest[] {
  const dir = order === 'asc' ? 1 : -1
  const key = (r: VacationRequest): [string | number, string] => {
    switch (sort) {
      case 'startDate':
        return [r.startDate, r.endDate]
      case 'status':
        return [STATUS_RANK[r.status], r.startDate]
      case 'employee':
        return [r.user?.fullName.toLowerCase() ?? '', r.startDate]
      default:
        return [r.createdAt, r.id]
    }
  }
  return [...list].sort((a, b) => {
    const [a1, a2] = key(a)
    const [b1, b2] = key(b)
    if (a1 !== b1) return (a1 < b1 ? -1 : 1) * dir
    if (a2 !== b2) return a2 < b2 ? -1 : 1
    return a.id < b.id ? -1 : 1
  })
}
