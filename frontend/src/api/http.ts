import axios, { AxiosError } from 'axios'
import type { ApiErrorBody } from '@/types/api'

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
  code: string
  message: string
  fields: Record<string, string>
}

/** Normalizes any thrown value into something a form can display. */
export function toApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiErrorBody | undefined
    if (body?.error) {
      const fields = Object.fromEntries((body.error.details?.fields ?? []).map((f) => [f.field, f.message]))
      return { status: error.response?.status, code: body.error.code, message: body.error.message, fields }
    }
    if (!error.response) {
      return { code: 'NETWORK', message: 'Cannot reach the server. Is the backend running?', fields: {} }
    }
  }
  return { code: 'UNKNOWN', message: 'Something went wrong. Please try again.', fields: {} }
}
