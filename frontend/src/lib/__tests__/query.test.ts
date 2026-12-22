import { describe, expect, it } from 'vitest'
import { isValidDate } from '../dates'
import { isUuid, queryPage, queryString } from '../query'
import { isRequestStatus } from '../status'

describe('URL query parsing', () => {
  it('accepts only real calendar dates inside the API range', () => {
    expect(isValidDate('2027-01-15')).toBe(true)
    expect(isValidDate('2028-02-29')).toBe(true) // leap year
    expect(isValidDate('2027-13-45')).toBe(false) // used to crash the calendar
    expect(isValidDate('2027-02-30')).toBe(false)
    expect(isValidDate('1999-12-31')).toBe(false)
    expect(isValidDate('2100-01-01')).toBe(false)
    expect(isValidDate('15/01/2027')).toBe(false)
    expect(isValidDate(undefined)).toBe(false)
  })

  it('reads the first string value of a parameter', () => {
    expect(queryString('PENDING')).toBe('PENDING')
    expect(queryString(['a', 'b'])).toBe('a')
    expect(queryString('')).toBeUndefined()
    expect(queryString(null)).toBeUndefined()
    expect(queryString(undefined)).toBeUndefined()
  })

  it('falls back to page 1 for anything but a positive integer', () => {
    expect(queryPage('3')).toBe(3)
    expect(queryPage('0')).toBe(1)
    expect(queryPage('-2')).toBe(1)
    expect(queryPage('1.5')).toBe(1)
    expect(queryPage('abc')).toBe(1)
    expect(queryPage(undefined)).toBe(1)
  })

  it('recognises statuses and ids', () => {
    expect(isRequestStatus('APPROVED')).toBe(true)
    expect(isRequestStatus('approved')).toBe(false)
    expect(isRequestStatus('DELETED')).toBe(false)
    expect(isUuid('0b7e7dd8-8a3c-4c1e-9d2f-3f7d2a1b5c6e')).toBe(true)
    expect(isUuid('42')).toBe(false)
  })
})
