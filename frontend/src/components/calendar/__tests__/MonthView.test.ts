import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { RequestStatus, type CalendarEntry } from '@/types/api'
import MonthView from '../MonthView.vue'

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dan', 'Eve', 'Finn', 'Gus', 'Hana', 'Ivo']
const busyDay: CalendarEntry[] = NAMES.map((name, i) => ({
  id: `r${i}`,
  userId: `u${i}`,
  userName: name,
  startDate: '2027-05-12',
  endDate: '2027-05-12',
  status: RequestStatus.APPROVED,
  isMine: false,
  workingDays: 1,
  days: 1,
  reason: null,
}))

const mountMonth = (entries: CalendarEntry[]) =>
  mount(MonthView, { props: { date: '2027-05-15', entries, holidays: [] }, attachTo: document.body })

describe('MonthView', () => {
  afterEach(() => (document.body.innerHTML = ''))

  it('draws only the weeks of the month: six rows for May 2027, four for February 2027', async () => {
    const may = mountMonth([])
    expect(may.find('[data-weeks]').attributes('data-weeks')).toBe('6')
    await may.setProps({ date: '2027-02-10' })
    expect(may.find('[data-weeks]').attributes('data-weeks')).toBe('4')
  })

  it('keeps a busy day to the names that fit and lists everyone behind "+N more"', async () => {
    const wrapper = mountMonth(busyDay)
    // A 7.25rem cell (the size before any measuring) has room for three rows: two names and "+7 more".
    const more = wrapper.get('[data-testid="day-more"]')
    expect(more.text()).toBe('+7 more')

    await more.trigger('click')
    await flushPromises()
    const popover = document.body.querySelector('[role="dialog"]')
    expect(popover?.textContent).toContain('9 people off')
    for (const name of NAMES) expect(popover?.textContent).toContain(name)
  })

  it('opens the request picked in the list', async () => {
    const wrapper = mountMonth(busyDay)
    await wrapper.get('[data-testid="day-more"]').trigger('click')
    await flushPromises()
    const chip = [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
      (b) => b.textContent?.trim() === 'Ivo',
    )
    chip!.click()
    await flushPromises()
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ id: 'r8' })
  })
})
