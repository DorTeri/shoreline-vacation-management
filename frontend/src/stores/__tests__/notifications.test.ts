import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { notificationsApi } from '@/api'
import { NotificationType, type AppNotification } from '@/types/api'
import { useNotificationsStore } from '../notifications'

vi.mock('@/api', () => ({ notificationsApi: { list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn() } }))

const notification = (id: string): AppNotification => ({
  id,
  type: NotificationType.REQUEST_SUBMITTED,
  message: 'Alice submitted a request',
  requestId: null,
  read: false,
  createdAt: '2027-03-10T10:00:00Z',
})
const respond = (...ids: string[]) =>
  vi.mocked(notificationsApi.list).mockResolvedValueOnce({ items: ids.map(notification), unreadCount: ids.length })

describe('notifications store', () => {
  beforeEach(() => {
    vi.mocked(notificationsApi.list).mockReset()
    setActivePinia(createPinia())
  })

  it('signals new arrivals so pages can reload, but not on the first load or when nothing changed', async () => {
    const store = useNotificationsStore()
    respond('n1')
    await store.refresh()
    expect(store.arrivals).toBe(0)

    respond('n1')
    await store.refresh()
    expect(store.arrivals).toBe(0)

    respond('n2', 'n1')
    await store.refresh()
    expect(store.arrivals).toBe(1)
    expect(store.unreadCount).toBe(2)
  })

  it('starts counting afresh after sign-out', async () => {
    const store = useNotificationsStore()
    respond('n1')
    await store.refresh()
    store.stop()
    respond('n9')
    await store.refresh()
    expect(store.arrivals).toBe(0)
  })
})
