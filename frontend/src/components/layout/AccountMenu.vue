<script setup lang="ts">
import { ChevronsUpDown, LogOut } from '@lucide/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { initials } from '@/lib/people'
import { RouteName } from '@/router/names'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import { useSummaryStore } from '@/stores/summary'

/** Who is signed in, and "Sign out". `compact` shows the avatar alone (phone header). */
defineProps<{ compact?: boolean }>()

const auth = useAuthStore()
const notifications = useNotificationsStore()
const summary = useSummaryStore()
const router = useRouter()
const roleLabel = computed(() => (auth.isValidator ? 'Validator' : 'Requester'))

async function logout() {
  notifications.stop()
  summary.reset()
  auth.logout()
  await router.push({ name: RouteName.LOGIN })
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        :class="compact ? 'size-9 rounded-full p-0' : 'h-auto w-full justify-start gap-3 px-2 py-2'"
        :aria-label="`Account: ${auth.user?.fullName}`"
      >
        <Avatar class="size-8"
          ><AvatarFallback class="bg-teal-50 text-xs font-semibold text-teal-800">{{
            initials(auth.user?.fullName)
          }}</AvatarFallback></Avatar
        >
        <template v-if="!compact">
          <span class="grid min-w-0 text-left">
            <span class="truncate text-sm font-semibold">{{ auth.user?.fullName }}</span>
            <span class="truncate text-xs font-normal text-muted-foreground">{{ roleLabel }}</span>
          </span>
          <ChevronsUpDown class="ml-auto text-muted-foreground" />
        </template>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent :align="compact ? 'end' : 'start'" :side="compact ? 'bottom' : 'top'" class="w-60">
      <DropdownMenuLabel>
        <p>{{ auth.user?.fullName }}</p>
        <p class="text-xs font-normal text-muted-foreground">{{ auth.user?.email }}</p>
        <p class="mt-1 text-xs font-normal text-muted-foreground">{{ roleLabel }}</p>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem @select="logout"><LogOut /> Sign out</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
