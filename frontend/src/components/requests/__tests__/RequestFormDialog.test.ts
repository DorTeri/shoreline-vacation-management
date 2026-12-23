import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { requestsApi } from '@/api'
import type { VacationDaysPreview } from '@/types/api'
import RequestFormDialog from '../RequestFormDialog.vue'

vi.mock('@/api', () => ({ requestsApi: { preview: vi.fn(), create: vi.fn(), update: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn() } }))

/** The README example, as the server answers it: Mon vacation, Tue 15 Aug 2028 a holiday, Wed vacation. */
const assumption: VacationDaysPreview = {
  startDate: '2028-08-14',
  endDate: '2028-08-16',
  calendarDays: 3,
  weekendDays: 0,
  holidays: [{ date: '2028-08-15', name: 'Assomption' }],
  deductedDays: 2,
  years: [{ year: 2028, allowance: 25, usedDays: 5, deductedDays: 2, remainingAfter: 18 }],
}

// The dialog renders in a portal on <body>.
const $ = (selector: string) => document.body.querySelector<HTMLElement>(selector)
const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve, 300)) // the form waits 250 ms for typing to settle
  await flushPromises()
}

async function openWithDates(start: string, end: string) {
  const wrapper = mount(RequestFormDialog, { props: { open: true }, attachTo: document.body })
  await flushPromises()
  for (const [id, value] of [
    ['startDate', start],
    ['endDate', end],
  ] as const) {
    const input = $(`#${id}`) as HTMLInputElement
    input.value = value
    input.dispatchEvent(new Event('input'))
  }
  await settle()
  return wrapper
}

describe('RequestFormDialog: vacation days breakdown', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(requestsApi.preview).mockReset()
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('shows the breakdown the server computed, holidays named and dated', async () => {
    vi.mocked(requestsApi.preview).mockResolvedValue(assumption)
    const wrapper = await openWithDates('2028-08-14', '2028-08-16')

    expect(requestsApi.preview).toHaveBeenCalledTimes(1)
    expect(requestsApi.preview).toHaveBeenCalledWith('2028-08-14', '2028-08-16', undefined)
    const breakdown = $('[data-testid="days-breakdown"]')!.textContent!.replace(/\s+/g, ' ')
    expect(breakdown).toMatch(/Calendar days ?3/)
    expect(breakdown).toMatch(/Weekend days ?0/)
    expect(breakdown).toMatch(/Public holidays on weekdays ?1/)
    expect($('[data-testid="deducted-days"]')!.textContent!.trim()).toBe('2 days')
    expect($('[data-testid="preview-holidays"]')!.textContent).toMatch(/Assomption · 15 Aug/)
    expect(breakdown).toMatch(/Left in 2028 after this ?18 days/)
    wrapper.unmount()
  })

  it("renders the server's deducted days, not a count of its own", async () => {
    // A number no Monday-to-Friday count of these dates gives: the form must show what the server says.
    vi.mocked(requestsApi.preview).mockResolvedValue({ ...assumption, deductedDays: 1 })
    const wrapper = await openWithDates('2028-08-14', '2028-08-16')
    expect($('[data-testid="deducted-days"]')!.textContent!.trim()).toBe('1 day')
    wrapper.unmount()
  })

  it('says when the calculation fails, and can try again', async () => {
    vi.mocked(requestsApi.preview).mockRejectedValueOnce(
      Object.assign(new Error('Request failed'), {
        isAxiosError: true,
        response: {
          status: 503,
          data: {
            error: {
              code: 'HOLIDAYS_UNAVAILABLE',
              message: 'Public holidays for 2029 have not been imported yet, so vacation days cannot be counted.',
            },
          },
        },
      }),
    )
    const wrapper = await openWithDates('2029-03-05', '2029-03-09')
    const alert = $('[data-testid="days-breakdown"] [role="alert"]')!
    expect(alert.textContent).toContain("Couldn't count the vacation days")
    expect(alert.textContent).toContain('Public holidays for 2029 have not been imported yet')
    expect($('[data-testid="deducted-days"]')).toBeNull()

    vi.mocked(requestsApi.preview).mockResolvedValueOnce({ ...assumption, startDate: '2029-03-05' })
    ;[...alert.querySelectorAll('button')].find((b) => b.textContent?.includes('Try again'))!.click()
    await flushPromises()
    expect(requestsApi.preview).toHaveBeenCalledTimes(2)
    expect($('[data-testid="deducted-days"]')!.textContent!.trim()).toBe('2 days')
    wrapper.unmount()
  })

  it('asks nothing for a reversed range', async () => {
    const wrapper = await openWithDates('2028-08-16', '2028-08-14')
    expect(requestsApi.preview).not.toHaveBeenCalled()
    expect($('[data-testid="days-breakdown"]')).toBeNull()
    wrapper.unmount()
  })
})

describe('RequestFormDialog: errors', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(requestsApi.preview).mockReset()
    vi.mocked(requestsApi.create).mockReset()
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  const setDate = (id: 'startDate' | 'endDate', value: string) => {
    const input = $(`#${id}`) as HTMLInputElement
    input.value = value
    input.dispatchEvent(new Event('input'))
  }
  const submitForm = async () => {
    $('#request-form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
  }

  it('clears the date errors as soon as the dates are corrected', async () => {
    vi.mocked(requestsApi.preview).mockResolvedValue(assumption)
    const wrapper = mount(RequestFormDialog, { props: { open: true }, attachTo: document.body })
    await flushPromises()
    await submitForm()
    expect(document.body.textContent).toContain('Start date is required.')
    expect(document.body.textContent).toContain('End date is required.')

    setDate('startDate', '2028-08-14')
    setDate('endDate', '2028-08-16')
    await settle()

    expect(document.body.textContent).not.toContain('Start date is required.')
    expect(document.body.textContent).not.toContain('End date is required.')
    expect($('#startDate')!.getAttribute('aria-invalid')).toBe('false')
    wrapper.unmount()
  })

  it("clears the server's answer once the input changes", async () => {
    vi.mocked(requestsApi.preview).mockResolvedValue(assumption)
    const message = 'You already have a vacation request overlapping these dates.'
    vi.mocked(requestsApi.create).mockRejectedValue(
      Object.assign(new Error('Request failed'), {
        isAxiosError: true,
        response: { status: 409, data: { error: { code: 'OVERLAPPING_REQUEST', message } } },
      }),
    )
    const wrapper = await openWithDates('2028-08-14', '2028-08-16')
    await submitForm()
    expect(document.body.textContent).toContain(message)

    setDate('endDate', '2028-08-17')
    await settle()
    expect(document.body.textContent).not.toContain(message)
    wrapper.unmount()
  })
})
