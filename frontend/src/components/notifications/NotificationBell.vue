<script setup lang="ts">
import { Bell, CheckCheck } from '@lucide/vue'
import { useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { timeAgo } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import type { AppNotification } from '@/types/api'

const store = useNotificationsStore()
const auth = useAuthStore()
const router = useRouter()

async function open(notification: AppNotification) {
  await store.markRead(notification)
  if (notification.requestId) {
    await router.push({ name: auth.homeRoute, query: { open: notification.requestId } })
  }
}
</script>

<template>
  <DropdownMenu @update:open="(o: boolean) => o && store.refresh()">
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon" class="relative" :aria-label="`Notifications (${store.unreadCount} unread)`">
        <Bell />
        <span
          v-if="store.unreadCount"
          class="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white"
        >
          {{ store.unreadCount > 9 ? '9+' : store.unreadCount }}
        </span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-80">
      <DropdownMenuLabel>Notifications</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <p v-if="!store.items.length" class="px-2 py-6 text-center text-sm text-muted-foreground">
        You're all caught up.
      </p>
      <DropdownMenuItem
        v-for="n in store.items"
        :key="n.id"
        class="flex cursor-pointer items-start gap-2 py-2"
        @select="open(n)"
      >
        <span :class="cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-blue-600')" />
        <span class="grid gap-0.5">
          <span :class="cn('text-sm leading-snug', !n.read && 'font-medium')">{{ n.message }}</span>
          <span class="text-xs text-muted-foreground">{{ timeAgo(n.createdAt) }}</span>
        </span>
      </DropdownMenuItem>
      <template v-if="store.unreadCount">
        <DropdownMenuSeparator />
        <!-- A menu item, so it is reachable with the arrow keys; the menu stays open to show the result. -->
        <DropdownMenuItem class="justify-center text-primary" @select.prevent="store.markAllRead()">
          <CheckCheck /> Mark all as read
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
