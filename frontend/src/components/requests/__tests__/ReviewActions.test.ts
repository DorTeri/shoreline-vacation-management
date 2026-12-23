import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { toast } from 'vue-sonner'
import { requestsApi } from '@/api'
import ReviewActions from '../ReviewActions.vue'

vi.mock('@/api', () => ({ requestsApi: { approve: vi.fn(), reject: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }))

const button = (wrapper: ReturnType<typeof mount>, label: string) =>
  wrapper.findAll('button').find((b) => b.text().includes(label))!

describe('ReviewActions', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(requestsApi.reject).mockReset()
    vi.mocked(requestsApi.approve).mockReset()
  })

  it('does not reject without a comment', async () => {
    const wrapper = mount(ReviewActions, { props: { requestId: 'r-1' } })
    await button(wrapper, 'Reject').trigger('click')

    expect(wrapper.text()).toContain('A comment is required to reject a request.')
    expect(requestsApi.reject).not.toHaveBeenCalled()
  })

  it('rejects with the trimmed comment', async () => {
    vi.mocked(requestsApi.reject).mockResolvedValue({ id: 'r-1' } as never)
    const wrapper = mount(ReviewActions, { props: { requestId: 'r-1' } })
    await wrapper.find('textarea').setValue('  Team is short that week  ')
    await button(wrapper, 'Reject').trigger('click')
    await flushPromises()

    expect(requestsApi.reject).toHaveBeenCalledWith('r-1', 'Team is short that week')
    expect(wrapper.emitted('reviewed')).toHaveLength(1)
  })

  it('approves without a comment', async () => {
    vi.mocked(requestsApi.approve).mockResolvedValue({ id: 'r-1' } as never)
    const wrapper = mount(ReviewActions, { props: { requestId: 'r-1' } })
    await button(wrapper, 'Approve').trigger('click')
    await flushPromises()

    expect(requestsApi.approve).toHaveBeenCalledWith('r-1', undefined)
  })

  it('after a 409 (decided elsewhere) keeps the message and asks the parent to refresh', async () => {
    const message = 'This request has already been approved.'
    const config = { headers: new AxiosHeaders() }
    vi.mocked(requestsApi.reject).mockRejectedValue(
      new AxiosError(message, 'ERR_BAD_REQUEST', config, null, {
        status: 409,
        statusText: '',
        headers: {},
        config,
        data: { error: { code: 'NOT_PENDING', message } },
      }),
    )
    const wrapper = mount(ReviewActions, { props: { requestId: 'r-1' } })
    await wrapper.find('textarea').setValue('Team is short that week')
    await button(wrapper, 'Reject').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain(message)
    expect(toast.warning).toHaveBeenCalledWith(message)
    expect(wrapper.emitted('outdated')).toHaveLength(1)
    expect(wrapper.emitted('reviewed')).toBeUndefined()
  })
})
