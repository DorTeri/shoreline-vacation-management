import { describe, expect, it } from 'vitest'
import { REASON_MAX_LENGTH } from '@/types/api'
import { reviewCommentError, validateRequestForm } from '../validation'

const TODAY = '2027-03-10'
const form = (startDate: string, endDate: string, reason = '') => ({ startDate, endDate, reason })

describe('request form validation', () => {
  it('accepts a valid request, including a one-day vacation starting today', () => {
    expect(validateRequestForm(form('2027-03-10', '2027-03-10'), TODAY)).toEqual({})
    expect(validateRequestForm(form('2027-04-01', '2027-04-05', 'Family trip'), TODAY)).toEqual({})
  })

  it('requires both dates', () => {
    const errors = validateRequestForm(form('', ''), TODAY)
    expect(errors.startDate).toMatch(/required/i)
    expect(errors.endDate).toMatch(/required/i)
  })

  it('rejects an end date before the start date', () => {
    expect(validateRequestForm(form('2027-04-05', '2027-04-01'), TODAY)).toEqual({
      endDate: 'The end date must be on or after the start date.',
    })
  })

  it('rejects a start date in the past', () => {
    expect(validateRequestForm(form('2027-03-09', '2027-03-12'), TODAY).startDate).toMatch(/past/)
  })

  it('rejects dates outside the range the API accepts', () => {
    expect(validateRequestForm(form('2100-01-01', '2100-01-02'), TODAY).startDate).toMatch(/between/)
  })

  it('limits the reason length', () => {
    expect(validateRequestForm(form('2027-04-01', '2027-04-01', 'x'.repeat(REASON_MAX_LENGTH)), TODAY)).toEqual({})
    expect(
      validateRequestForm(form('2027-04-01', '2027-04-01', 'x'.repeat(REASON_MAX_LENGTH + 1)), TODAY).reason,
    ).toBeDefined()
  })
})

describe('review comment', () => {
  it('is required to reject, blank or not', () => {
    expect(reviewCommentError('reject', '')).toMatch(/required/)
    expect(reviewCommentError('reject', '   ')).toMatch(/required/)
    expect(reviewCommentError('reject', 'Team is short that week')).toBeUndefined()
  })

  it('is optional to approve', () => {
    expect(reviewCommentError('approve', '')).toBeUndefined()
  })
})
