import { defineStore } from 'pinia'
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { notificationsApi } from '@/api'
import type { AppNotification } from '@/types/api'

const POLL_MS = 30_000

export const useNotificationsStore = defineStore('notifications', () => {
  const items = ref<AppNotification[]>([])
  const unreadCount = ref(0)
  let timer: ReturnType<typeof setInterval> | undefined

  async function refresh() {
    try {
      const data = await notificationsApi.list()
      items.value = data.items
      unreadCount.value = data.unreadCount
    } catch {
      // Polling is best effort; a 401 is handled globally by the http interceptor.
    }
  }

  function start() {
    stop()
    void refresh()
    timer = setInterval(refresh, POLL_MS)
  }

  function stop() {
    clearInterval(timer)
    timer = undefined
    items.value = []
    unreadCount.value = 0
  }

  // Both updates are optimistic. If the call fails, the server's state is reloaded (which undoes the change);
  // they never throw, so opening a notification still navigates.
  async function markRead(notification: AppNotification) {
    if (notification.read) return
    notification.read = true
    unreadCount.value = Math.max(unreadCount.value - 1, 0)
    try {
      await notificationsApi.markRead(notification.id)
    } catch {
      await refresh()
    }
  }

  async function markAllRead() {
    items.value.forEach((n) => (n.read = true))
    unreadCount.value = 0
    try {
      await notificationsApi.markAllRead()
    } catch {
      toast.error('Could not mark the notifications as read.')
      await refresh()
    }
  }

  return { items, unreadCount, start, stop, refresh, markRead, markAllRead }
})
