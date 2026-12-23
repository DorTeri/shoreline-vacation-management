import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { employeesApi } from '@/api'
import type { Employee } from '@/types/api'
import EmployeeFormDialog from '../EmployeeFormDialog.vue'

vi.mock('@/api', () => ({ employeesApi: { create: vi.fn(), update: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn() } }))

const ERIN: Employee = {
  id: 'e-1',
  email: 'erin@example.com',
  fullName: 'Erin Walsh',
  annualAllowance: 25,
  isActive: true,
  createdAt: '2027-01-04T09:00:00.000Z',
}

/** An API error as axios delivers it, with the backend's `{ error }` body. */
function apiError(status: number, code: string, message: string) {
  const config = { headers: new AxiosHeaders() }
  return new AxiosError(message, 'ERR_BAD_REQUEST', config, null, {
    status,
    statusText: '',
    headers: {},
    config,
    data: { error: { code, message } },
  })
}

let mounted: VueWrapper | undefined

/** The dialog renders in a portal on document.body, so the page is queried instead of the wrapper. */
async function mountDialog(employee: Employee | null = null) {
  mounted = mount(EmployeeFormDialog, { props: { open: true, employee }, attachTo: document.body })
  await flushPromises()
  return mounted
}

const page = () => new DOMWrapper(document.body)
const field = (id: string) => page().find<HTMLInputElement>(`#${id}`)
/** The text around a field: its label, input and error message. */
const fieldText = (id: string) => field(id).element.parentElement?.textContent ?? ''
const submit = async () => {
  await page().find('form').trigger('submit')
  await flushPromises()
}

describe('EmployeeFormDialog', () => {
  beforeEach(() => {
    vi.mocked(employeesApi.create).mockReset()
    vi.mocked(employeesApi.update).mockReset()
  })
  afterEach(() => mounted?.unmount())

  it('starts a new employee at the default allowance and asks for a password', async () => {
    await mountDialog()
    expect(field('employee-allowance').element.value).toBe('25')
    expect(field('employee-password').exists()).toBe(true)
  })

  it('does not call the API while the form is invalid', async () => {
    await mountDialog()
    await field('employee-name').setValue('Erin Walsh')
    await field('employee-email').setValue('erin@example.com')
    await field('employee-allowance').setValue('-3')
    await field('employee-password').setValue('short')
    await submit()

    expect(fieldText('employee-allowance')).toContain('Enter a whole number of days')
    expect(fieldText('employee-password')).toContain('At least 8 characters.')
    expect(employeesApi.create).not.toHaveBeenCalled()
  })

  it('creates the employee with trimmed values and a numeric allowance', async () => {
    vi.mocked(employeesApi.create).mockResolvedValue({ ...ERIN, annualAllowance: 18 })
    const wrapper = await mountDialog()
    await field('employee-name').setValue('  Erin Walsh ')
    await field('employee-email').setValue(' erin@example.com ')
    await field('employee-allowance').setValue('18')
    await field('employee-password').setValue('Welcome2027!')
    await submit()

    expect(employeesApi.create).toHaveBeenCalledWith({
      fullName: 'Erin Walsh',
      email: 'erin@example.com',
      annualAllowance: 18,
      password: 'Welcome2027!',
    })
    expect(wrapper.emitted('saved')?.[0]).toEqual([{ ...ERIN, annualAllowance: 18 }])
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
  })

  it('edits without a password and shows a refused allowance cut under the allowance field', async () => {
    const message = 'The allowance cannot be lower than the 8 working day(s) already reserved in 2027.'
    vi.mocked(employeesApi.update).mockRejectedValue(apiError(422, 'ALLOWANCE_BELOW_RESERVED', message))
    const wrapper = await mountDialog(ERIN)
    expect(field('employee-password').exists()).toBe(false)
    expect(field('employee-name').element.value).toBe('Erin Walsh')

    await field('employee-allowance').setValue('5')
    await submit()

    expect(employeesApi.update).toHaveBeenCalledWith('e-1', {
      fullName: 'Erin Walsh',
      email: 'erin@example.com',
      annualAllowance: 5,
    })
    expect(fieldText('employee-allowance')).toContain(message)
    expect(wrapper.emitted('saved')).toBeUndefined()
  })

  it('shows a taken email under the email field', async () => {
    vi.mocked(employeesApi.create).mockRejectedValue(
      apiError(409, 'EMAIL_TAKEN', 'Another account already uses this email.'),
    )
    await mountDialog()
    await field('employee-name').setValue('Erin Walsh')
    await field('employee-email').setValue('alice@example.com')
    await field('employee-password').setValue('Welcome2027!')
    await submit()

    expect(fieldText('employee-email')).toContain('Another account already uses this email.')
  })

  it('clears a field error as soon as that field is corrected, and leaves the others', async () => {
    await mountDialog()
    await field('employee-allowance').setValue('-3')
    await field('employee-password').setValue('short')
    await submit()
    expect(fieldText('employee-password')).toContain('At least 8 characters.')
    expect(fieldText('employee-name')).toContain('Full name is required.')

    await field('employee-password').setValue('Welcome2027!')

    // The same words come back as a plain hint, no longer as an error.
    expect(field('employee-password').attributes('aria-invalid')).toBe('false')
    expect(field('employee-password').element.parentElement?.querySelector('.text-destructive')).toBeNull()
    expect(fieldText('employee-name')).toContain('Full name is required.')
    expect(fieldText('employee-allowance')).toContain('Enter a whole number of days')
  })

  it('clears a server error once the user changes the input', async () => {
    vi.mocked(employeesApi.create).mockRejectedValue(
      apiError(409, 'EMAIL_TAKEN', 'Another account already uses this email.'),
    )
    await mountDialog()
    await field('employee-name').setValue('Erin Walsh')
    await field('employee-email').setValue('alice@example.com')
    await field('employee-password').setValue('Welcome2027!')
    await submit()
    expect(fieldText('employee-email')).toContain('Another account already uses this email.')

    await field('employee-email').setValue('erin@example.com')
    expect(fieldText('employee-email')).not.toContain('Another account already uses this email.')
  })
})
