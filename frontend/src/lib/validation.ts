import { isValidDate, MAX_DATE, MIN_DATE } from '@/lib/dates'
import {
  COMMENT_MAX_LENGTH,
  FULL_NAME_MAX_LENGTH,
  MAX_ANNUAL_ALLOWANCE,
  PASSWORD_MIN_LENGTH,
  REASON_MAX_LENGTH,
  type IsoDate,
  type ReviewDecision,
  type VacationRequestInput,
} from '@/types/api'

export type RequestFormErrors = Partial<Record<keyof VacationRequestInput, string>>

/**
 * Same rules as the server, checked in the browser for a fast answer. The server stays the authority.
 * `today` is passed in so the rule is easy to test and never goes stale in an open form.
 */
export function validateRequestForm(
  form: { startDate: string; endDate: string; reason: string },
  today: IsoDate,
): RequestFormErrors {
  const errors: RequestFormErrors = {}
  const outOfRange = `Pick a date between ${MIN_DATE} and ${MAX_DATE}.`

  if (!form.startDate) errors.startDate = 'Start date is required.'
  else if (!isValidDate(form.startDate)) errors.startDate = outOfRange
  else if (form.startDate < today) errors.startDate = 'A vacation cannot start in the past.'

  if (!form.endDate) errors.endDate = 'End date is required.'
  else if (!isValidDate(form.endDate)) errors.endDate = outOfRange
  else if (form.startDate && form.endDate < form.startDate)
    errors.endDate = 'The end date must be on or after the start date.'

  if (form.reason.trim().length > REASON_MAX_LENGTH) errors.reason = `At most ${REASON_MAX_LENGTH} characters.`
  return errors
}

/** Business rule: rejecting needs a comment (approving does not). Returns the error to show, if any. */
export function reviewCommentError(decision: ReviewDecision, comment: string): string | undefined {
  if (decision === 'reject' && !comment.trim()) return 'A comment is required to reject a request.'
  if (comment.trim().length > COMMENT_MAX_LENGTH) return `At most ${COMMENT_MAX_LENGTH} characters.`
  return undefined
}

export interface EmployeeForm {
  fullName: string
  email: string
  /** Text from a number input: '' when empty. */
  annualAllowance: string | number
  password: string
}
export type EmployeeFormErrors = Partial<Record<keyof EmployeeForm, string>>

/** A light format check; the server normalises and validates the email for real. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Same rules as POST/PUT /employees. The password is only asked for (and checked) when creating. */
export function validateEmployeeForm(form: EmployeeForm, options: { isNew: boolean }): EmployeeFormErrors {
  const errors: EmployeeFormErrors = {}
  const name = form.fullName.trim()
  if (!name) errors.fullName = 'Full name is required.'
  else if (name.length > FULL_NAME_MAX_LENGTH) errors.fullName = `At most ${FULL_NAME_MAX_LENGTH} characters.`

  if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = 'Enter a valid email.'

  const allowance = String(form.annualAllowance).trim()
  if (!/^\d+$/.test(allowance)) errors.annualAllowance = 'Enter a whole number of days (0 or more).'
  else if (Number(allowance) > MAX_ANNUAL_ALLOWANCE) errors.annualAllowance = `At most ${MAX_ANNUAL_ALLOWANCE} days.`

  if (options.isNew && form.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `At least ${PASSWORD_MIN_LENGTH} characters.`
  }
  return errors
}
