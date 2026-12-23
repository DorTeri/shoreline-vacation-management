import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { notificationsApi } from '@/api'
import { NotificationType, type AppNotification } from '@/types/api'
import NotificationBell from '../NotificationBell.vue'

vi.mock('@/api', () => ({ notificationsApi: { list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const notification = (i: number): AppNotification => ({
  id: `n${i}`,
  type: NotificationType.REQUEST_SUBMITTED,
  message: `Employee ${i} submitted a vacation request with a long reason that wraps over several lines`,
  requestId: null,
  read: false,
  createdAt: '2027-03-10T10:00:00Z',
})

describe('NotificationBell', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('scrolls only the list, so the unread count and "Mark all as read" stay in view', async () => {
    setActivePinia(createPinia())
    const items = Array.from({ length: 30 }, (_, i) => notification(i + 1))
    vi.mocked(notificationsApi.list).mockResolvedValue({ items, unreadCount: 30 })
    const wrapper = mount(NotificationBell, { attachTo: document.body })

    await wrapper.get('button').trigger('keydown', { key: 'Enter' })
    await flushPromises()

    const menu = document.querySelector<HTMLElement>('[role="menu"]')!
    const list = menu.querySelector<HTMLElement>('[data-testid="notification-list"]')!
    expect(list.querySelectorAll('[role="menuitem"]')).toHaveLength(30)
    // The menu itself is capped and does not scroll; the list fills what is left and scrolls.
    expect(menu.className).toContain('max-h-[min(32rem,var(--reka-dropdown-menu-content-available-height))]')
    expect(menu.className).toContain('overflow-hidden')
    expect(menu.className).not.toContain('overflow-y-auto')
    expect(list.className).toContain('overflow-y-auto')
    expect(list.className).toContain('min-h-0')
    // Header and footer are outside the scrolling list.
    expect(list.textContent).not.toContain('30 unread')
    expect(menu.textContent).toContain('30 unread')
    const markAll = [...menu.querySelectorAll('[role="menuitem"]')].find((el) =>
      el.textContent?.includes('Mark all as read'),
    )
    expect(markAll).toBeDefined()
    expect(list.contains(markAll!)).toBe(false)
    wrapper.unmount()
  })
})
