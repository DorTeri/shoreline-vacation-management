import type { IsoDate } from '@/types/api'

// Calendar dates are 'YYYY-MM-DD' strings; maths happens on UTC midnights so no time zone shifts a day.
const DAY_MS = 86_400_000
const toMs = (d: IsoDate) => Date.parse(`${d}T00:00:00Z`)
const fromMs = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10)

export const addDays = (d: IsoDate, n: number): IsoDate => fromMs(toMs(d) + n * DAY_MS)
export const dayOfWeek = (d: IsoDate) => new Date(toMs(d)).getUTCDay() // 0 = Sunday
export const isWeekend = (d: IsoDate) => [0, 6].includes(dayOfWeek(d))
export const calendarDays = (start: IsoDate, end: IsoDate) => Math.round((toMs(end) - toMs(start)) / DAY_MS) + 1

export function workingDays(start: IsoDate, end: IsoDate): number {
  let count = 0
  for (let d = start; d <= end; d = addDays(d, 1)) if (!isWeekend(d)) count++
  return count
}

/** Monday of the week containing `d` (weeks start on Monday). */
export const startOfWeek = (d: IsoDate) => addDays(d, -((dayOfWeek(d) + 6) % 7))
export const startOfMonth = (d: IsoDate) => `${d.slice(0, 7)}-01`
export function addMonths(d: IsoDate, n: number): IsoDate {
  const [y, m] = d.split('-').map(Number)
  const date = new Date(Date.UTC(y!, m! - 1 + n, 1))
  return fromMs(date.getTime())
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

export const formatDate = (d: IsoDate) => shortFmt.format(toMs(d))
export const formatLongDate = (d: IsoDate) => longFmt.format(toMs(d))
export const formatMonth = (d: IsoDate) => monthFmt.format(toMs(d))
export const formatDayMonth = (d: IsoDate) => dayMonthFmt.format(toMs(d))
export const formatRange = (start: IsoDate, end: IsoDate) =>
  start === end ? formatDate(start) : `${formatDayMonth(start)} → ${formatDate(end)}`
export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

export function timeAgo(iso: string): string {
  const seconds = Math.round((Date.now() - Date.parse(iso)) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}
