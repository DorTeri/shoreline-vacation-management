import { isValidDate, MAX_DATE, MIN_DATE } from '@/lib/dates'
import {
  COMMENT_MAX_LENGTH,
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
