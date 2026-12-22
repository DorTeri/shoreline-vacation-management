import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { authApi } from '@/api'
import { setUnauthorizedListener, toApiError, TOKEN_KEY } from '@/api/http'
import { RouteName } from '@/router/names'
import { Role, type User } from '@/types/api'

/** What the app needs to know about the signed-in user (all of it is also in the token). */
export type SessionUser = Pick<User, 'id' | 'email' | 'fullName' | 'role'>

/** Claims the backend puts in the JWT (see backend AuthService.sign). */
interface TokenClaims {
  sub: string
  email: string
  name: string
  role: Role
  exp?: number
}

function isTokenClaims(value: unknown): value is TokenClaims {
  if (typeof value !== 'object' || value === null) return false
  const c = value as Record<string, unknown>
  return (
    typeof c.sub === 'string' &&
    typeof c.email === 'string' &&
    typeof c.name === 'string' &&
    (c.role === Role.REQUESTER || c.role === Role.VALIDATOR) &&
    (c.exp === undefined || typeof c.exp === 'number')
  )
}

/** Reads the JWT payload without verifying it (the server does that) to know who is signed in and until when. */
export function decodeToken(token: string): TokenClaims | undefined {
  const payload = token.split('.')[1]
  if (!payload) return undefined
  try {
    const claims: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    return isTokenClaims(claims) ? claims : undefined
  } catch {
    return undefined
  }
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem(TOKEN_KEY))
  const user = ref<SessionUser | null>(null)
  /** True when the session ended on its own (expired / revoked), not by clicking "Sign out". */
  const sessionExpired = ref(false)
  let restoring: Promise<void> | undefined
  let expiryTimer: ReturnType<typeof setTimeout> | undefined

  const isAuthenticated = computed(() => !!token.value && !!user.value)
  const isValidator = computed(() => user.value?.role === Role.VALIDATOR)
  const isRequester = computed(() => user.value?.role === Role.REQUESTER)
  const homeRoute = computed<RouteName>(() => (isValidator.value ? RouteName.OVERVIEW : RouteName.MY_REQUESTS))
  /** The page where a request opens with `?open=<id>` (notifications link there). */
  const requestsRoute = computed<RouteName>(() => (isValidator.value ? RouteName.REVIEW : RouteName.MY_REQUESTS))

  function scheduleExpiry(exp: number | undefined) {
    clearTimeout(expiryTimer)
    if (exp) expiryTimer = setTimeout(expire, Math.max(exp * 1000 - Date.now(), 0))
  }

  function setSession(newToken: string, newUser: SessionUser) {
    sessionExpired.value = false
    token.value = newToken
    user.value = newUser
    localStorage.setItem(TOKEN_KEY, newToken)
    scheduleExpiry(decodeToken(newToken)?.exp)
  }

  async function login(email: string, password: string) {
    const result = await authApi.login(email, password)
    setSession(result.token, result.user)
  }

  function logout() {
    clearTimeout(expiryTimer)
    token.value = null
    user.value = null
    localStorage.removeItem(TOKEN_KEY)
  }

  function expire() {
    sessionExpired.value = true
    logout()
  }

  /**
   * On page load: turn a stored token back into a user. Runs once.
   * Only a 401 ends the session; if the server is unreachable the user stays signed in
   * with the identity from the token, and the pages show their own errors.
   */
  function restore(): Promise<void> {
    restoring ??= (async () => {
      if (!token.value) return
      const claims = decodeToken(token.value)
      if (!claims || (claims.exp !== undefined && claims.exp * 1000 <= Date.now())) return logout()
      try {
        user.value = await authApi.me()
      } catch (e) {
        const error = toApiError(e)
        if (error.status === 401) return logout()
        user.value = { id: claims.sub, email: claims.email, fullName: claims.name, role: claims.role }
        toast.warning('Could not reach the server.', { description: error.message })
      }
      scheduleExpiry(claims.exp)
    })()
    return restoring
  }

  setUnauthorizedListener(() => {
    if (token.value) expire()
  })

  return {
    token,
    user,
    sessionExpired,
    isAuthenticated,
    isValidator,
    isRequester,
    homeRoute,
    requestsRoute,
    login,
    logout,
    restore,
  }
})
