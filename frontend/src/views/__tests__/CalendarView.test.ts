import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { calendarApi } from '@/api'
import { monthRange } from '@/lib/calendar'
import { today } from '@/lib/dates'
import { RequestStatus, type CalendarResponse } from '@/types/api'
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

const empty = (from = '', to = ''): CalendarResponse => ({
  from,
  to,
  entries: [],
  holidays: [],
  missingHolidayYears: [],
})

describe('CalendarView query parameters', () => {
  beforeEach(() => vi.mocked(calendarApi.range).mockReset().mockResolvedValue(empty()))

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

describe('CalendarView public holidays', () => {
  // Real 2027 holidays of metropolitan France, as the server returns them for May 2027.
  const may: CalendarResponse = {
    ...empty('2027-04-26', '2027-06-06'),
    holidays: [
      { date: '2027-05-01', name: '1er mai' },
      { date: '2027-05-06', name: 'Ascension' },
      { date: '2027-05-08', name: '8 mai' },
      { date: '2027-05-17', name: 'Lundi de Pentecôte' },
    ],
    entries: [
      {
        id: 'r1',
        userId: 'u1',
        userName: 'Alice Martin',
        startDate: '2027-05-03',
        endDate: '2027-05-07',
        days: 5,
        workingDays: 4,
        status: RequestStatus.APPROVED,
        reason: null,
        isMine: false,
      },
    ],
  }
  beforeEach(() => vi.mocked(calendarApi.range).mockReset().mockResolvedValue(may))

  it('marks each holiday on its day in the month view, apart from the requests, with a legend entry', async () => {
    const { wrapper } = await mountAt('/calendar?date=2027-05-15&view=month')
    const ascension = wrapper.get('[data-holiday="Ascension"]')
    expect(ascension.text()).toContain('Ascension')
    expect(ascension.classes()).toContain('bg-violet-50/70')
    // The request chip on the same day is still there, and it is not styled as a holiday.
    expect(ascension.text()).toContain('Alice')
    expect(wrapper.findAll('[data-holiday]').map((d) => d.attributes('data-holiday'))).toEqual([
      '1er mai',
      'Ascension',
      '8 mai',
      'Lundi de Pentecôte',
    ])
    expect(wrapper.text()).toContain('Public holiday')
  })

  it('names the holiday in the week view', async () => {
    const { wrapper } = await mountAt('/calendar?date=2027-05-17&view=week')
    const day = wrapper.get('[data-holiday="Lundi de Pentecôte"]')
    expect(day.text()).toContain('Public holiday: Lundi de Pentecôte')
  })

  it('says when the holidays of a year are not imported, instead of showing none', async () => {
    vi.mocked(calendarApi.range).mockResolvedValue({
      ...empty('2029-02-26', '2029-04-08'),
      missingHolidayYears: [2029],
    })
    const { wrapper } = await mountAt('/calendar?date=2029-03-15&view=month')
    expect(wrapper.get('[data-testid="missing-holidays"]').text()).toContain('2029')
  })
})
