import { describe, expect, it } from 'vitest'
import { busyDays, daysBetween, heatRows, monthlyUsage, nextTimeOff, workingDaysByMonth } from '@/lib/analytics'
import { RequestStatus, type CalendarEntry, type VacationRequest } from '@/types/api'

const request = (startDate: string, endDate: string, status: RequestStatus) =>
  ({ id: `${startDate}-${status}`, startDate, endDate, status }) as VacationRequest

const entry = (userId: string, startDate: string, endDate: string): CalendarEntry => ({
  id: `${userId}-${startDate}`,
  userId,
  userName: userId.toUpperCase(),
  startDate,
  endDate,
  days: 1,
  workingDays: 1,
  status: RequestStatus.APPROVED,
  reason: null,
  isMine: false,
})

describe('analytics', () => {
  it('splits working days by month, like the server', () => {
    // Thu 29 Apr to Tue 4 May 2027: 2 days in April, 2 in May (1 and 2 May are a weekend).
    const months = workingDaysByMonth('2027-04-29', '2027-05-04', 2027)
    expect(months[3]).toBe(2)
    expect(months[4]).toBe(2)
    expect(workingDaysByMonth('2027-12-30', '2028-01-04', 2028)[0]).toBe(2)
  })

  it('counts approved and pending days per month, ignoring rejected and cancelled', () => {
    const months = monthlyUsage(
      [
        request('2027-01-04', '2027-01-06', RequestStatus.APPROVED),
        request('2027-01-20', '2027-01-20', RequestStatus.PENDING),
        request('2027-02-01', '2027-02-05', RequestStatus.REJECTED),
        request('2027-02-08', '2027-02-08', RequestStatus.CANCELLED),
      ],
      2027,
    )
    expect(months[0]).toEqual({ month: 1, approvedDays: 3, pendingDays: 1 })
    expect(months[1]).toEqual({ month: 2, approvedDays: 0, pendingDays: 0 })
  })

  it('finds the next time off, including one under way', () => {
    const list = [
      request('2027-03-01', '2027-03-02', RequestStatus.APPROVED),
      request('2027-04-01', '2027-04-02', RequestStatus.PENDING),
      request('2027-03-09', '2027-03-12', RequestStatus.APPROVED),
      request('2027-03-20', '2027-03-21', RequestStatus.REJECTED),
    ]
    expect(nextTimeOff(list, '2027-03-10')?.startDate).toBe('2027-03-09')
    expect(nextTimeOff(list, '2027-03-13')?.startDate).toBe('2027-04-01')
    expect(nextTimeOff(list, '2027-05-01')).toBeNull()
    expect(daysBetween('2027-03-10', '2027-03-23')).toBe(13)
  })

  it('builds one row per person and flags weekdays with 3 or more people off', () => {
    const dates = ['2027-03-12', '2027-03-13', '2027-03-15'] // Fri, Sat, Mon
    const entries = [
      entry('bob', '2027-03-12', '2027-03-15'),
      entry('alice', '2027-03-12', '2027-03-12'),
      entry('carla', '2027-03-11', '2027-03-13'),
      entry('dan', '2027-04-01', '2027-04-02'), // outside the window
    ]
    const rows = heatRows(entries, dates)
    expect(rows.map((r) => r.userName)).toEqual(['ALICE', 'BOB', 'CARLA'])
    expect(rows[0]!.cells.map((c) => !!c)).toEqual([true, false, false])
    expect(busyDays(entries, dates)).toEqual(['2027-03-12']) // Saturday never counts
  })
})
