/** "1 day", "3 days". English only; the app has no translations. */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${Math.abs(count) === 1 ? singular : pluralForm}`
}

/** Like plural(), for a day count the server could not compute (public holidays of that year not imported). */
export function pluralDays(count: number | null, singular = 'day'): string {
  return count === null ? `– ${singular}s` : plural(count, singular)
}
