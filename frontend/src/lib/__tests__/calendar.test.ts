import { describe, expect, it } from 'vitest'
import {
  buildMonthGrid,
  buildTimeline,
  buildWeekGrid,
  chipCapacity,
  entriesOn,
  isBusy,
  monthRange,
  splitDayEntries,
  weekRange,
} from '../calendar'
import { RequestStatus, type CalendarEntry } from '@/types/api'

const entry = (
  id: string,
  startDate: string,
  endDate: string,
  status: CalendarEntry['status'] = RequestStatus.APPROVED,
  userName = id,
): CalendarEntry => ({
  id,
  userId: id,
  userName,
  startDate,
  endDate,
  days: 1,
  workingDays: 1,
  status,
  reason: null,
  isMine: false,
})

describe('calendar grid', () => {
  it('month view: 6 weeks starting on the Monday before the 1st', () => {
    // 1 Jan 2027 is a Friday -> grid starts Monday 28 Dec 2026
    const grid = buildMonthGrid('2027-01-15', [], '2027-01-15')
    expect(grid).toHaveLength(6)
    expect(grid.every((w) => w.length === 7)).toBe(true)
    expect(grid[0]![0]!.date).toBe('2026-12-28')
    expect(grid[0]![0]!.inMonth).toBe(false)
    expect(grid[0]![4]!.date).toBe('2027-01-01')
    expect(monthRange('2027-01-15')).toEqual({ from: '2026-12-28', to: '2027-02-07' })
  })

  it('highlights today and weekends', () => {
    const days = buildMonthGrid('2027-01-15', [], '2027-01-15').flat()
    expect(days.filter((d) => d.isToday).map((d) => d.date)).toEqual(['2027-01-15'])
    expect(days.find((d) => d.date === '2027-01-16')!.isWeekend).toBe(true)
  })

  it('places a multi-day vacation on every day it covers', () => {
    const days = buildWeekGrid('2027-01-13', [entry('a', '2027-01-12', '2027-01-14')], '2027-01-01')
    expect(weekRange('2027-01-13')).toEqual({ from: '2027-01-11', to: '2027-01-17' })
    expect(days.map((d) => d.entries.length)).toEqual([0, 1, 1, 1, 0, 0, 0])
  })

  it('lists approved before pending, then by name', () => {
    const list = entriesOn('2027-01-12', [
      entry('z', '2027-01-12', '2027-01-12', RequestStatus.PENDING, 'Zoe'),
      entry('b', '2027-01-12', '2027-01-12', RequestStatus.APPROVED, 'Bob'),
      entry('a', '2027-01-12', '2027-01-12', RequestStatus.APPROVED, 'Alice'),
    ])
    expect(list.map((e) => e.userName)).toEqual(['Alice', 'Bob', 'Zoe'])
  })

  it('flags busy working days only', () => {
    const three = [
      entry('a', '2027-01-15', '2027-01-16'),
      entry('b', '2027-01-15', '2027-01-16'),
      entry('c', '2027-01-15', '2027-01-16'),
    ]
    const days = buildWeekGrid('2027-01-15', three, '2027-01-01')
    expect(isBusy(days.find((d) => d.date === '2027-01-15')!)).toBe(true) // Friday
    expect(isBusy(days.find((d) => d.date === '2027-01-16')!)).toBe(false) // Saturday
  })

  it('builds a month timeline with one row per person and bars clipped to the month', () => {
    const mine = { ...entry('me', '2027-02-10', '2027-02-11'), isMine: true }
    const { days, rows } = buildTimeline(
      '2027-02-15',
      [
        entry('zed', '2027-01-28', '2027-02-02'),
        entry('amy', '2027-02-26', '2027-03-03'),
        mine,
        entry('old', '2027-01-04', '2027-01-05'),
      ],
      '2027-02-10',
    )
    expect(days).toHaveLength(28)
    expect(days[9]!.isToday).toBe(true)
    expect(rows.map((r) => r.userName)).toEqual(['me', 'amy', 'zed']) // you first, January-only left out
    expect(rows[1]!.bars[0]).toMatchObject({ start: 26, span: 3, continuesBefore: false, continuesAfter: true })
    expect(rows[2]!.bars[0]).toMatchObject({ start: 1, span: 2, continuesBefore: true, continuesAfter: false })
  })
})

describe('month cell overflow', () => {
  it('fits more chips in taller cells, fewer on a public holiday', () => {
    expect(chipCapacity(116, false)).toBe(3) // tablets: the fixed 7.25rem row
    expect(chipCapacity(116, true)).toBe(2)
    expect(chipCapacity(66, false)).toBe(1) // a short laptop window
    expect(chipCapacity(40, false)).toBe(0) // only the day number fits
    expect(chipCapacity(10, true)).toBe(0)
  })

  it('shows every name when they fit and a "+N more" row when they do not', () => {
    const names = ['a', 'b', 'c', 'd', 'e']
    expect(splitDayEntries(names, 5)).toEqual({ shown: names, hidden: 0 })
    expect(splitDayEntries(names, 3)).toEqual({ shown: ['a', 'b'], hidden: 3 })
    expect(splitDayEntries(names, 1)).toEqual({ shown: [], hidden: 5 })
    expect(splitDayEntries(names, 0)).toEqual({ shown: [], hidden: 5 })
    expect(splitDayEntries([], 0)).toEqual({ shown: [], hidden: 0 })
  })
})
