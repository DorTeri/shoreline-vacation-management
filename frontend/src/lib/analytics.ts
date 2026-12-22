import { BUSY_THRESHOLD, entriesOn } from '@/lib/calendar'
import { addDays, calendarDays, isWeekend } from '@/lib/dates'
import { RequestStatus, type CalendarEntry, type IsoDate, type VacationRequest } from '@/types/api'

/** `count` consecutive dates starting at `from`. */
export const dateRange = (from: IsoDate, count: number): IsoDate[] =>
  Array.from({ length: count }, (_, i) => addDays(from, i))

/** The next approved or pending vacation that has not ended yet (one under way counts). */
export function nextTimeOff(requests: VacationRequest[], today: IsoDate): VacationRequest | null {
  return (
    requests
      .filter((r) => (r.status === RequestStatus.APPROVED || r.status === RequestStatus.PENDING) && r.endDate >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null
  )
}

/** Whole days from `from` to `to` (0 on the same day, negative in the past). */
export const daysBetween = (from: IsoDate, to: IsoDate) => calendarDays(from, to) - 1

/** Weekdays in the window when at least BUSY_THRESHOLD people are off. */
export function busyDays(entries: CalendarEntry[], dates: IsoDate[]): IsoDate[] {
  return dates.filter((d) => !isWeekend(d) && entriesOn(d, entries).length >= BUSY_THRESHOLD)
}

export interface HeatRow {
  userId: string
  userName: string
  /** One cell per date: the entry covering it, or null. */
  cells: (CalendarEntry | null)[]
}

/** One row per person off at least once in `dates`, by name: the "who's off" grid. */
export function heatRows(entries: CalendarEntry[], dates: IsoDate[]): HeatRow[] {
  const rows = new Map<string, HeatRow>()
  for (const e of entries) {
    if (e.endDate < dates[0]! || e.startDate > dates[dates.length - 1]!) continue
    const row = rows.get(e.userId) ?? { userId: e.userId, userName: e.userName, cells: dates.map(() => null) }
    dates.forEach((d, i) => {
      if (e.startDate <= d && d <= e.endDate) row.cells[i] = e
    })
    rows.set(e.userId, row)
  }
  return [...rows.values()].sort((a, b) => a.userName.localeCompare(b.userName))
}
