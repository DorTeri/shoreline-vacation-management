import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeJwt, userFor } from '@/__tests__/fakeJwt'
import { authApi } from '@/api'
import { TOKEN_KEY } from '@/api/http'
import { Role } from '@/types/api'

vi.mock('@/api', () => ({ authApi: { login: vi.fn(), me: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { warning: vi.fn(), info: vi.fn(), error: vi.fn() } }))
// The guard is what is under test, not the pages: stub them so the first navigation does not compile
// every view (that cold compile made this test time out once under load).
const page = vi.hoisted(() => ({ default: { render: () => null } }))
vi.mock('@/layouts/AppLayout.vue', () => page)
vi.mock('@/views/LoginView.vue', () => page)
vi.mock('@/views/MyRequestsView.vue', () => page)
vi.mock('@/views/OverviewView.vue', () => page)
vi.mock('@/views/ReviewView.vue', () => page)
vi.mock('@/views/CalendarView.vue', () => page)
vi.mock('@/views/EmployeesView.vue', () => page)
vi.mock('@/views/NotFoundView.vue', () => page)

/** A fresh router (and auth store) per test, signed in with `role` or signed out. */
async function setup(role?: Role) {
  localStorage.clear()
  if (role) {
    localStorage.setItem(TOKEN_KEY, fakeJwt(role))
    vi.mocked(authApi.me).mockResolvedValue(userFor(role))
  }
  setActivePinia(createPinia())
  vi.resetModules()
  const { router } = await import('../index')
  return router
}

async function visit(path: string, role?: Role) {
  const router = await setup(role)
  await router.push(path)
  return router.currentRoute.value.fullPath
}

describe('router guards', () => {
  beforeEach(() => vi.mocked(authApi.me).mockReset())

  it('sends a signed-out visitor to the login page, remembering where they were going', async () => {
    const router = await setup()
    await router.push('/review?status=APPROVED')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/review?status=APPROVED')
  })

  it('keeps requesters out of the review and overview pages', async () => {
    expect(await visit('/review', Role.REQUESTER)).toBe('/my-requests')
    expect(await visit('/overview', Role.REQUESTER)).toBe('/my-requests')
  })

  it('keeps validators out of "my requests"', async () => {
    expect(await visit('/my-requests', Role.VALIDATOR)).toBe('/overview')
  })

  it('opens employee management to validators only', async () => {
    expect(await visit('/employees', Role.VALIDATOR)).toBe('/employees')
    expect(await visit('/employees', Role.REQUESTER)).toBe('/my-requests')
  })

  it('lets both roles open the calendar', async () => {
    expect(await visit('/calendar', Role.REQUESTER)).toBe('/calendar')
    expect(await visit('/calendar', Role.VALIDATOR)).toBe('/calendar')
  })

  it('sends a signed-in user away from the login page to their home', async () => {
    expect(await visit('/login', Role.VALIDATOR)).toBe('/overview')
    expect(await visit('/', Role.REQUESTER)).toBe('/my-requests')
  })
})
