import { describe, expect, it } from 'vitest'
import { busyDays, daysBetween, heatRows, nextTimeOff } from '@/lib/analytics'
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
