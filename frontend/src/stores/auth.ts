import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { authApi } from '@/api'
import { setUnauthorizedListener, TOKEN_KEY } from '@/api/http'
import type { User } from '@/types/api'

/** Reads the JWT `exp` claim (no verification: the server does that) to log out on expiry. */
function tokenExpiresAt(token: string): number | undefined {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.exp === 'number' ? payload.exp * 1000 : undefined
  } catch {
    return undefined
  }
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem(TOKEN_KEY))
  const user = ref<User | null>(null)
  let restoring: Promise<void> | undefined
  let expiryTimer: ReturnType<typeof setTimeout> | undefined

  const isAuthenticated = computed(() => !!token.value && !!user.value)
  const isValidator = computed(() => user.value?.role === 'VALIDATOR')
  const isRequester = computed(() => user.value?.role === 'REQUESTER')
  const homeRoute = computed(() => (isValidator.value ? '/review' : '/my-requests'))

  function scheduleExpiry(value: string) {
    clearTimeout(expiryTimer)
    const expiresAt = tokenExpiresAt(value)
    if (expiresAt) expiryTimer = setTimeout(logout, Math.max(expiresAt - Date.now(), 0))
  }

  function setSession(newToken: string, newUser: User) {
    token.value = newToken
    user.value = newUser
    localStorage.setItem(TOKEN_KEY, newToken)
    scheduleExpiry(newToken)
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

  /** On page load: turn a stored token back into a user (or drop it). Runs once. */
  function restore(): Promise<void> {
    restoring ??= (async () => {
      if (!token.value) return
      const expiresAt = tokenExpiresAt(token.value)
      if (expiresAt && expiresAt <= Date.now()) return logout()
      try {
        user.value = await authApi.me()
        scheduleExpiry(token.value)
      } catch {
        logout()
      }
    })()
    return restoring
  }

  setUnauthorizedListener(() => {
    if (token.value) logout()
  })

  return { token, user, isAuthenticated, isValidator, isRequester, homeRoute, login, logout, restore }
})
