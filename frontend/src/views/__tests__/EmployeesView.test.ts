import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { employeesApi } from '@/api'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RouteName } from '@/router/names'
import type { Employee } from '@/types/api'
import EmployeesView from '../EmployeesView.vue'

vi.mock('@/api', () => ({
  employeesApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), deactivate: vi.fn(), reactivate: vi.fn() },
  statsApi: {
    overview: vi.fn().mockResolvedValue({
      year: 2027,
      today: '2027-03-10',
      pendingCount: 0,
      oldestPendingSubmittedAt: null,
      offToday: [],
      months: [],
      people: [],
    }),
  },
}))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const employee = (id: string, fullName: string, isActive = true): Employee => ({
  id,
  fullName,
  email: `${fullName.split(' ')[0].toLowerCase()}@example.com`,
  annualAllowance: 25,
  isActive,
  createdAt: '2027-01-04T09:00:00.000Z',
})
const ALICE = employee('a-1', 'Alice Martin')
const BOB = employee('b-1', 'Bob Cohen', false)

let wrapper: VueWrapper | undefined

async function mountView() {
  const blank = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/employees', component: blank },
      { path: '/review', name: RouteName.REVIEW, component: blank },
    ],
  })
  await router.push('/employees')
  // App.vue provides tooltips to every page; the test does the same.
  const app = defineComponent({ render: () => h(TooltipProvider, null, () => h(EmployeesView)) })
  wrapper = mount(app, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

/** Desktop table rows (the phone list renders the same people a second time, hidden by CSS). */
const rowNames = (w: VueWrapper) => w.findAll('tbody tr').map((row) => row.find('p').text())

describe('EmployeesView', () => {
  beforeEach(() => {
    vi.mocked(employeesApi.list).mockResolvedValue([ALICE, BOB])
    vi.mocked(employeesApi.deactivate).mockReset()
  })
  afterEach(() => wrapper?.unmount())

  it('lists employees with their status and filters them by search', async () => {
    const w = await mountView()
    expect(rowNames(w)).toEqual(['Alice Martin', 'Bob Cohen'])
    expect(w.find('tbody').text()).toContain('Active')
    expect(w.find('tbody').text()).toContain('Inactive')
    expect(w.text()).toContain('1 active · 1 inactive')

    await w.find('input[type="search"]').setValue('BOB@')
    expect(rowNames(w)).toEqual(['Bob Cohen'])
    await w.find('input[type="search"]').setValue('nobody')
    expect(w.text()).toContain('No employees match this search.')
  })

  it('explains a refused deactivation and links to the pending requests', async () => {
    const config = { headers: new AxiosHeaders() }
    const message = 'This employee has 1 pending request(s). Approve or reject them before deactivating the account.'
    vi.mocked(employeesApi.deactivate).mockRejectedValue(
      new AxiosError(message, 'ERR_BAD_REQUEST', config, null, {
        status: 409,
        statusText: '',
        headers: {},
        config,
        data: { error: { code: 'PENDING_REQUESTS_EXIST', message } },
      }),
    )
    const w = await mountView()
    await w.find('button[aria-label="Deactivate Alice Martin"]').trigger('click')
    await flushPromises()

    const dialog = new DOMWrapper(document.body).find('[role="alertdialog"]')
    await dialog
      .findAll('button')
      .find((b) => b.text() === 'Deactivate')!
      .trigger('click')
    await flushPromises()

    expect(employeesApi.deactivate).toHaveBeenCalledWith('a-1')
    expect(dialog.text()).toContain(message)
    const link = dialog.find('a')
    expect(link.text()).toBe('Review their pending requests')
    expect(link.attributes('href')).toBe('/review?status=PENDING&userId=a-1')
  })
})
