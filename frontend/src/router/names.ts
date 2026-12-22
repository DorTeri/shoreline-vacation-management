/** Route names, so navigation never relies on hand-typed strings. */
export const RouteName = {
  LOGIN: 'login',
  HOME: 'home',
  OVERVIEW: 'overview',
  MY_REQUESTS: 'my-requests',
  REVIEW: 'review',
  EMPLOYEES: 'employees',
  CALENDAR: 'calendar',
  NOT_FOUND: 'not-found',
} as const
export type RouteName = (typeof RouteName)[keyof typeof RouteName]
