import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requestsApi } from '@/api'
import ReviewActions from '../ReviewActions.vue'

vi.mock('@/api', () => ({ requestsApi: { approve: vi.fn(), reject: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn() } }))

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
})
