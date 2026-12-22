import { describe, expect, it } from 'vitest'
import { REASON_MAX_LENGTH } from '@/types/api'
import { reviewCommentError, validateEmployeeForm, validateRequestForm } from '../validation'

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

describe('employee form validation', () => {
  const employee = (patch: Partial<Parameters<typeof validateEmployeeForm>[0]> = {}) => ({
    fullName: 'Erin Walsh',
    email: 'erin@example.com',
    annualAllowance: '25',
    password: 'Welcome2027!',
    ...patch,
  })

  it('accepts a valid new employee, including an allowance of 0', () => {
    expect(validateEmployeeForm(employee(), { isNew: true })).toEqual({})
    expect(validateEmployeeForm(employee({ annualAllowance: 0 }), { isNew: true })).toEqual({})
  })

  it('only accepts a whole, non-negative allowance within the limit', () => {
    for (const annualAllowance of ['', '-1', '2.5', 'ten', '366']) {
      expect(validateEmployeeForm(employee({ annualAllowance }), { isNew: false })).toHaveProperty('annualAllowance')
    }
  })

  it('requires a name, a valid email and, for a new account only, a long enough password', () => {
    const errors = validateEmployeeForm(employee({ fullName: '  ', email: 'erin@', password: 'short' }), {
      isNew: true,
    })
    expect(Object.keys(errors).sort()).toEqual(['email', 'fullName', 'password'])
    expect(validateEmployeeForm(employee({ password: '' }), { isNew: false })).toEqual({})
  })
})
