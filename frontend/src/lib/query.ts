import type { LocationQueryValue } from 'vue-router'

type QueryValue = LocationQueryValue | LocationQueryValue[] | undefined

/** The first string value of a URL query parameter (`?a=1&a=2` gives '1'), if any. */
export function queryString(value: QueryValue): string | undefined {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' && first !== '' ? first : undefined
}

/** A page number from the URL: a positive integer, otherwise 1. */
export function queryPage(value: QueryValue): number {
  const page = Number(queryString(value))
  return Number.isInteger(page) && page >= 1 ? page : 1
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)
