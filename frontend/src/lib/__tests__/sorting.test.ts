import { describe, expect, it } from 'vitest'
import { plural } from '@/lib/plural'
import { DEFAULT_SORT, nextSort, sortRequests } from '@/lib/sorting'
import { RequestStatus, type VacationRequest } from '@/types/api'

const request = (id: string, startDate: string, status: RequestStatus, createdAt: string): VacationRequest => ({
  id,
  user: { id: 'u1', fullName: 'Alice', email: 'alice@example.com' },
  startDate,
  endDate: startDate,
  days: 1,
  workingDays: 1,
  reason: null,
  status,
  reviewer: null,
  reviewComment: null,
  reviewedAt: null,
  createdAt,
  updatedAt: createdAt,
})

describe('sorting', () => {
  it('flips the active column and starts a new column in its natural order', () => {
    expect(nextSort(DEFAULT_SORT, 'createdAt')).toEqual({ sort: 'createdAt', order: 'asc' })
    expect(nextSort(DEFAULT_SORT, 'employee')).toEqual({ sort: 'employee', order: 'asc' })
    expect(nextSort({ sort: 'startDate', order: 'asc' }, 'startDate')).toEqual({ sort: 'startDate', order: 'desc' })
  })

  it('sorts my requests by dates, by status in workflow order, and by submission', () => {
    const list = [
      request('a', '2027-03-01', RequestStatus.CANCELLED, '2027-01-03T10:00:00Z'),
      request('b', '2027-01-10', RequestStatus.APPROVED, '2027-01-01T10:00:00Z'),
      request('c', '2027-02-01', RequestStatus.PENDING, '2027-01-02T10:00:00Z'),
    ]
    expect(sortRequests(list, { sort: 'startDate', order: 'asc' }).map((r) => r.id)).toEqual(['b', 'c', 'a'])
    expect(sortRequests(list, { sort: 'startDate', order: 'desc' }).map((r) => r.id)).toEqual(['a', 'c', 'b'])
    expect(sortRequests(list, { sort: 'status', order: 'asc' }).map((r) => r.id)).toEqual(['c', 'b', 'a'])
    expect(sortRequests(list, DEFAULT_SORT).map((r) => r.id)).toEqual(['a', 'c', 'b'])
    // The input is not reordered in place.
    expect(list.map((r) => r.id)).toEqual(['a', 'b', 'c'])
  })

  it('writes counts with the right singular or plural', () => {
    expect(plural(1, 'day')).toBe('1 day')
    expect(plural(0, 'day')).toBe('0 days')
    expect(plural(5, 'working day')).toBe('5 working days')
  })
})
