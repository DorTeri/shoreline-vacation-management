import { addDays, addMonths, isWeekend, startOfMonth, startOfWeek, today as todayFn } from '@/lib/dates'
import { RequestStatus, type CalendarEntry, type IsoDate } from '@/types/api'

export type CalendarViewMode = 'month' | 'week' | 'timeline'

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

/** The calendar month itself, first to last day: the timeline view. */
export function monthDaysRange(anyDayInMonth: IsoDate): { from: IsoDate; to: IsoDate } {
  const from = startOfMonth(anyDayInMonth)
  return { from, to: addDays(addMonths(from, 1), -1) }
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

/**
 * Month view sizes (px) that decide how many name chips a day cell can show: the cell padding and border,
 * the day-number row, the public-holiday line, and one chip with the gap above it.
 */
export const MONTH_CELL = { padding: 13, header: 28, holiday: 18, chip: 20, gap: 4 } as const

/** How many chip rows fit in a month cell this tall (0 when only the day number fits). */
export function chipCapacity(cellHeight: number, hasHoliday: boolean): number {
  const free = cellHeight - MONTH_CELL.padding - MONTH_CELL.header - (hasHoliday ? MONTH_CELL.holiday : 0)
  return Math.max(0, Math.floor((free + MONTH_CELL.gap) / (MONTH_CELL.chip + MONTH_CELL.gap)))
}

/**
 * A busy day never grows its cell: with room for `capacity` rows it shows every name when they all fit,
 * otherwise `capacity - 1` names and a "+N more" row that lists the rest.
 */
export function splitDayEntries<T>(entries: readonly T[], capacity: number): { shown: T[]; hidden: number } {
  if (entries.length <= capacity) return { shown: [...entries], hidden: 0 }
  const shown = entries.slice(0, Math.max(0, capacity - 1))
  return { shown, hidden: entries.length - shown.length }
}

export interface TimelineBar {
  entry: CalendarEntry
  /** 1-based column of the first day shown, and how many days it covers within the month. */
  start: number
  span: number
  /** The vacation goes on before or after this month. */
  continuesBefore: boolean
  continuesAfter: boolean
}

export interface TimelineRow {
  userId: string
  userName: string
  isMine: boolean
  bars: TimelineBar[]
}

/** The month as one row per person who is off in it (you first, then by name), with a bar per vacation. */
export function buildTimeline(anyDayInMonth: IsoDate, entries: CalendarEntry[], today: IsoDate = todayFn()) {
  const { from, to } = monthDaysRange(anyDayInMonth)
  const count = Number(to.slice(8, 10))
  const days = Array.from({ length: count }, (_, i) => makeDay(addDays(from, i), [], today))
  const rows = new Map<string, TimelineRow>()
  for (const entry of entries) {
    if (entry.endDate < from || entry.startDate > to) continue
    const first = entry.startDate < from ? from : entry.startDate
    const last = entry.endDate > to ? to : entry.endDate
    const start = Number(first.slice(8, 10))
    const row = rows.get(entry.userId) ?? {
      userId: entry.userId,
      userName: entry.userName,
      isMine: entry.isMine,
      bars: [],
    }
    row.bars.push({
      entry,
      start,
      span: Number(last.slice(8, 10)) - start + 1,
      continuesBefore: entry.startDate < from,
      continuesAfter: entry.endDate > to,
    })
    rows.set(entry.userId, row)
  }
  const sorted = [...rows.values()].sort((a, b) =>
    a.isMine === b.isMine ? a.userName.localeCompare(b.userName) : a.isMine ? -1 : 1,
  )
  return { days, rows: sorted }
}
