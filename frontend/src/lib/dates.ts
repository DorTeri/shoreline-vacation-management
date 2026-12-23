import type { IsoDate } from '@/types/api'

// Calendar dates are 'YYYY-MM-DD' strings; maths happens on UTC midnights so no time zone shifts a day.
const DAY_MS = 86_400_000
const toMs = (d: IsoDate) => Date.parse(`${d}T00:00:00Z`)
const fromMs = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10)

/** Dates the API accepts (same bounds as the backend). */
export const MIN_DATE: IsoDate = '2000-01-01'
export const MAX_DATE: IsoDate = '2099-12-31'

/** A real 'YYYY-MM-DD' calendar date (2027-02-30 is not) inside the range the API accepts. */
export function isValidDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const ms = toMs(value)
  return !Number.isNaN(ms) && fromMs(ms) === value && value >= MIN_DATE && value <= MAX_DATE
}

export const addDays = (d: IsoDate, n: number): IsoDate => fromMs(toMs(d) + n * DAY_MS)
export const dayOfWeek = (d: IsoDate) => new Date(toMs(d)).getUTCDay() // 0 = Sunday
export const isWeekend = (d: IsoDate) => [0, 6].includes(dayOfWeek(d))
export const calendarDays = (start: IsoDate, end: IsoDate) => Math.round((toMs(end) - toMs(start)) / DAY_MS) + 1

/** Monday of the week containing `d` (weeks start on Monday). */
export const startOfWeek = (d: IsoDate) => addDays(d, -((dayOfWeek(d) + 6) % 7))
export const startOfMonth = (d: IsoDate) => `${d.slice(0, 7)}-01`
export function addMonths(d: IsoDate, n: number): IsoDate {
  const year = Number(d.slice(0, 4))
  const month = Number(d.slice(5, 7))
  return fromMs(Date.UTC(year, month - 1 + n, 1))
}

/** Today in the browser's time zone. */
export function today(): IsoDate {
  const now = new Date()
  return fromMs(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
const shortFmt = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
const longFmt = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const monthFmt = fmt({ month: 'long', year: 'numeric' })
const dayMonthFmt = fmt({ day: 'numeric', month: 'short' })
const weekdayFmt = fmt({ weekday: 'short' })

export const formatDate = (d: IsoDate) => shortFmt.format(toMs(d))
export const formatLongDate = (d: IsoDate) => longFmt.format(toMs(d))
export const formatMonth = (d: IsoDate) => monthFmt.format(toMs(d))
export const formatDayMonth = (d: IsoDate) => dayMonthFmt.format(toMs(d))
export const formatWeekday = (d: IsoDate) => weekdayFmt.format(toMs(d))
/** "3 Feb → 7 Feb 2027"; both years when they differ ("30 Dec 2026 → 5 Jan 2027"), so it never reads as one year. */
export function formatRange(start: IsoDate, end: IsoDate): string {
  if (start === end) return formatDate(start)
  const from = start.slice(0, 4) === end.slice(0, 4) ? formatDayMonth(start) : formatDate(start)
  return `${from} → ${formatDate(end)}`
}

// Timestamps (createdAt, ...) are instants, not calendar dates: shown in the browser's time zone.
// Slicing the ISO string would give the UTC date, a day off for late-evening or early-morning events.
const localDateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const localDateTimeFmt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
export const formatTimestampDate = (iso: string) => localDateFmt.format(new Date(iso))
export const formatDateTime = (iso: string) => localDateTimeFmt.format(new Date(iso))

export function timeAgo(iso: string): string {
  const seconds = Math.round((Date.now() - Date.parse(iso)) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}
