import axios, { AxiosError } from 'axios'
import { ErrorCode, type ApiErrorBody } from '@/types/api'

export const TOKEN_KEY = 'vm.token'

/** All calls go to /api, proxied by Vite to the backend (same origin, no CORS). */
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api',
  timeout: 15_000,
})

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

type UnauthorizedListener = () => void
let onUnauthorized: UnauthorizedListener | undefined

/** The auth store registers itself here, so a 401 anywhere logs the user out (no import cycle). */
export function setUnauthorizedListener(listener: UnauthorizedListener): void {
  onUnauthorized = listener
}

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const isLogin = error.config?.url?.includes('/auth/login')
    if (error.response?.status === 401 && !isLogin) onUnauthorized?.()
    return Promise.reject(error)
  },
)

export interface ApiError {
  status?: number
  code: ErrorCode
  message: string
  fields: Record<string, string>
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** True for the `{ error: { code, message } }` body every API error uses. */
export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    isRecord(value) &&
    isRecord(value.error) &&
    typeof value.error.code === 'string' &&
    typeof value.error.message === 'string'
  )
}

/**
 * With `responseType: 'blob'` an error body (e.g. 422 EXPORT_TOO_LARGE) arrives as a Blob.
 * Parse it back to JSON so toApiError can show the server's message.
 */
export async function parseBlobErrorBody(error: unknown): Promise<unknown> {
  if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
    try {
      error.response.data = JSON.parse(await error.response.data.text())
    } catch {
      // Not JSON: toApiError falls back to a generic message.
    }
  }
  return error
}

/** Normalizes any thrown value into something a form can display. */
export function toApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    const body: unknown = error.response?.data
    if (isApiErrorBody(body)) {
      const fields = Object.fromEntries((body.error.details?.fields ?? []).map((f) => [f.field, f.message]))
      return { status: error.response?.status, code: body.error.code, message: body.error.message, fields }
    }
    if (!error.response) {
      return { code: ErrorCode.NETWORK, message: 'Cannot reach the server. Is the backend running?', fields: {} }
    }
  }
  return { code: ErrorCode.UNKNOWN, message: 'Something went wrong. Please try again.', fields: {} }
}
