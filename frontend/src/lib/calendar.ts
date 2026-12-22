import { addDays, isWeekend, startOfMonth, startOfWeek, today as todayFn } from '@/lib/dates'
import { RequestStatus, type CalendarEntry, type IsoDate } from '@/types/api'

export type CalendarViewMode = 'month' | 'week'

export interface CalendarDay {
  date: IsoDate
  dayNumber: number
  inMonth: boolean
  isToday: boolean
  isWeekend: boolean
  entries: CalendarEntry[]
}

/** Entries covering a given day, approved first then by name. */
export function entriesOn(date: IsoDate, entries: CalendarEntry[]): CalendarEntry[] {
  return entries
    .filter((e) => e.startDate <= date && date <= e.endDate)
    .sort((a, b) =>
      a.status === b.status ? a.userName.localeCompare(b.userName) : a.status === RequestStatus.APPROVED ? -1 : 1,
    )
}

function makeDay(date: IsoDate, entries: CalendarEntry[], today: IsoDate, month?: string): CalendarDay {
  return {
    date,
    dayNumber: Number(date.slice(8, 10)),
    inMonth: month ? date.startsWith(month) : true,
    isToday: date === today,
    isWeekend: isWeekend(date),
    entries: entriesOn(date, entries),
  }
}

/** First and last day displayed by the month view: always 6 full weeks starting on Monday. */
export function monthRange(anyDayInMonth: IsoDate): { from: IsoDate; to: IsoDate } {
  const from = startOfWeek(startOfMonth(anyDayInMonth))
  return { from, to: addDays(from, 41) }
}

export function weekRange(anyDay: IsoDate): { from: IsoDate; to: IsoDate } {
  const from = startOfWeek(anyDay)
  return { from, to: addDays(from, 6) }
}

/** 6 rows x 7 days for the month containing `anyDayInMonth`. */
export function buildMonthGrid(
  anyDayInMonth: IsoDate,
  entries: CalendarEntry[],
  today: IsoDate = todayFn(),
): CalendarDay[][] {
  const { from } = monthRange(anyDayInMonth)
  const month = anyDayInMonth.slice(0, 7)
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => makeDay(addDays(from, week * 7 + day), entries, today, month)),
  )
}

export function buildWeekGrid(anyDay: IsoDate, entries: CalendarEntry[], today: IsoDate = todayFn()): CalendarDay[] {
  const { from } = weekRange(anyDay)
  return Array.from({ length: 7 }, (_, i) => makeDay(addDays(from, i), entries, today))
}

/** Feature "team conflicts": a day is busy when at least this many people are off. */
export const BUSY_THRESHOLD = 3
export const isBusy = (day: CalendarDay) => !day.isWeekend && day.entries.length >= BUSY_THRESHOLD
