import { describe, expect, it } from 'vitest'
import { formatRange } from '../dates'

describe('formatRange', () => {
  it('shows a single day once', () => {
    expect(formatRange('2027-02-08', '2027-02-08')).toBe('8 Feb 2027')
  })

  it('shows the year once when both dates are in the same year', () => {
    expect(formatRange('2027-02-08', '2027-02-12')).toBe('8 Feb → 12 Feb 2027')
  })

  it('shows both years when the range crosses into the next year', () => {
    expect(formatRange('2026-12-30', '2027-01-05')).toBe('30 Dec 2026 → 5 Jan 2027')
  })
})
