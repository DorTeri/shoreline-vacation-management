<script setup lang="ts">
import { CalendarCheck, CalendarDays, ClipboardCheck, LogOut, TreePalm, Users } from '@lucide/vue'
import { computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import NotificationBell from '@/components/notifications/NotificationBell.vue'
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
import { RouteName } from '@/router/names'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'

const auth = useAuthStore()
const notifications = useNotificationsStore()
const router = useRouter()

const links = computed(() => [
  ...(auth.isRequester
    ? [{ name: RouteName.MY_REQUESTS, label: 'My requests', icon: CalendarCheck }]
    : [
        { name: RouteName.REVIEW, label: 'Review', icon: ClipboardCheck },
        { name: RouteName.EMPLOYEES, label: 'Employees', icon: Users },
      ]),
  { name: RouteName.CALENDAR, label: 'Team calendar', icon: CalendarDays },
])

const initials = computed(() =>
  (auth.user?.fullName ?? '?')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase(),
)

onMounted(() => notifications.start())
onUnmounted(() => notifications.stop())

async function logout() {
  notifications.stop()
  auth.logout()
  await router.push({ name: RouteName.LOGIN })
}
</script>

<template>
  <div class="min-h-screen bg-muted/40">
    <header class="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:gap-6">
        <RouterLink to="/" class="flex items-center gap-2 font-semibold">
          <span class="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground"
            ><TreePalm class="size-4"
          /></span>
          Vacations
        </RouterLink>
        <nav class="flex gap-1">
          <RouterLink
            v-for="link in links"
            :key="link.name"
            :to="{ name: link.name }"
            class="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            active-class="bg-muted text-foreground font-medium"
          >
            <component :is="link.icon" class="size-4" />
            <!-- The label stays readable by screen readers when the icon is shown alone. -->
            <span class="sr-only sm:not-sr-only">{{ link.label }}</span>
          </RouterLink>
        </nav>
        <div class="ml-auto flex items-center gap-2">
          <NotificationBell />
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button variant="ghost" class="gap-2 px-1.5">
                <Avatar class="size-7"
                  ><AvatarFallback class="text-xs">{{ initials }}</AvatarFallback></Avatar
                >
                <span class="hidden text-sm md:inline">{{ auth.user?.fullName }}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="w-56">
              <DropdownMenuLabel>
                <p>{{ auth.user?.fullName }}</p>
                <p class="text-xs font-normal text-muted-foreground">{{ auth.user?.email }}</p>
                <p class="mt-1 text-xs font-normal text-muted-foreground">
                  {{ auth.isValidator ? 'Validator' : 'Requester' }}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem @select="logout"><LogOut /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-4 py-6">
      <RouterView />
    </main>
  </div>
</template>
