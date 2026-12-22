import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { calendarApi } from '@/api'
import { monthRange } from '@/lib/calendar'
import { today } from '@/lib/dates'
import CalendarView from '../CalendarView.vue'

vi.mock('@/api', () => ({ calendarApi: { range: vi.fn() } }))

async function mountAt(url: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/calendar', component: CalendarView }],
  })
  await router.push(url)
  const wrapper = mount(CalendarView, { global: { plugins: [createPinia(), router] } })
  await flushPromises()
  return { wrapper, router }
}

describe('CalendarView query parameters', () => {
  beforeEach(() => vi.mocked(calendarApi.range).mockReset().mockResolvedValue([]))

  it('shows the requested month', async () => {
    await mountAt('/calendar?date=2027-01-15')
    const { from, to } = monthRange('2027-01-15')
    expect(calendarApi.range).toHaveBeenLastCalledWith(from, to)
  })

  it('falls back to today and cleans the URL when the date is impossible', async () => {
    const { wrapper, router } = await mountAt('/calendar?date=2027-13-45&view=month')
    const { from, to } = monthRange(today())
    expect(calendarApi.range).toHaveBeenLastCalledWith(from, to)
    expect(router.currentRoute.value.query).toEqual({ view: 'month' })
    expect(wrapper.text()).toContain('Team calendar')
  })

  it('shows an error with a retry button when the calendar cannot load', async () => {
    vi.mocked(calendarApi.range).mockRejectedValueOnce(new Error('boom'))
    const { wrapper } = await mountAt('/calendar?date=2027-01-15')
    expect(wrapper.text()).toContain('Could not load the data')

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Retry'))!
      .trigger('click')
    await flushPromises()
    expect(calendarApi.range).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('Could not load the data')
  })
})
