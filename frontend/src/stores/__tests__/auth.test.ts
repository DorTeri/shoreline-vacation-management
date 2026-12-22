import { AxiosError, type AxiosResponse } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeJwt, userFor } from '@/__tests__/fakeJwt'
import { authApi } from '@/api'
import { TOKEN_KEY } from '@/api/http'
import { Role } from '@/types/api'
import { decodeToken, useAuthStore } from '../auth'

vi.mock('@/api', () => ({ authApi: { login: vi.fn(), me: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { warning: vi.fn(), info: vi.fn(), error: vi.fn() } }))

const unauthorized = () =>
  new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 401,
    data: { error: { code: 'UNAUTHENTICATED', message: 'Your session is invalid.' } },
  } as AxiosResponse)

describe('auth store', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(authApi.me).mockReset()
    vi.mocked(authApi.login).mockReset()
    setActivePinia(createPinia())
  })

  it('logs in, stores the token and logs out on request', async () => {
    const token = fakeJwt(Role.VALIDATOR)
    vi.mocked(authApi.login).mockResolvedValue({ token, expiresIn: '8h', user: userFor(Role.VALIDATOR) })
    const auth = useAuthStore()

    await auth.login('claire@example.com', 'Password123!')
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.isValidator).toBe(true)
    expect(auth.homeRoute).toBe('overview')
    expect(localStorage.getItem(TOKEN_KEY)).toBe(token)

    auth.logout()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.sessionExpired).toBe(false) // a sign-out is not an expiry
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('marks the session as expired when the token runs out', async () => {
    vi.useFakeTimers()
    try {
      const token = fakeJwt(Role.REQUESTER, { exp: Math.floor(Date.now() / 1000) + 60 })
      vi.mocked(authApi.login).mockResolvedValue({ token, expiresIn: '1m', user: userFor(Role.REQUESTER) })
      const auth = useAuthStore()
      await auth.login('alice@example.com', 'Password123!')

      vi.advanceTimersByTime(61_000)
      expect(auth.sessionExpired).toBe(true)
      expect(auth.isAuthenticated).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('restores the user from a stored token', async () => {
    localStorage.setItem(TOKEN_KEY, fakeJwt(Role.REQUESTER))
    vi.mocked(authApi.me).mockResolvedValue(userFor(Role.REQUESTER))
    const auth = useAuthStore()

    await auth.restore()
    expect(auth.isRequester).toBe(true)
    expect(auth.user?.fullName).toBe('Alice Requester')
  })

  it('keeps the session when the server cannot be reached', async () => {
    localStorage.setItem(TOKEN_KEY, fakeJwt(Role.VALIDATOR))
    vi.mocked(authApi.me).mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'))
    const auth = useAuthStore()

    await auth.restore()
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.user).toEqual({
      id: 'u-1',
      email: 'claire@example.com',
      fullName: 'Claire Validator',
      role: Role.VALIDATOR,
    })
    expect(localStorage.getItem(TOKEN_KEY)).not.toBeNull()
  })

  it('logs out when the server answers 401 (e.g. the user was deleted)', async () => {
    localStorage.setItem(TOKEN_KEY, fakeJwt(Role.REQUESTER))
    vi.mocked(authApi.me).mockRejectedValue(unauthorized())
    const auth = useAuthStore()

    await auth.restore()
    expect(auth.isAuthenticated).toBe(false)
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('drops an expired or malformed token without calling the server', async () => {
    localStorage.setItem(TOKEN_KEY, fakeJwt(Role.REQUESTER, { exp: Math.floor(Date.now() / 1000) - 10 }))
    await useAuthStore().restore()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()

    setActivePinia(createPinia())
    localStorage.setItem(TOKEN_KEY, 'not-a-jwt')
    await useAuthStore().restore()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(authApi.me).not.toHaveBeenCalled()
  })

  it('validates the token claims instead of trusting them', () => {
    expect(decodeToken(fakeJwt(Role.VALIDATOR))?.role).toBe(Role.VALIDATOR)
    expect(decodeToken(fakeJwt(Role.VALIDATOR, { role: 'ADMIN' }))).toBeUndefined()
    expect(decodeToken(fakeJwt(Role.VALIDATOR, { sub: 42 }))).toBeUndefined()
  })
})
