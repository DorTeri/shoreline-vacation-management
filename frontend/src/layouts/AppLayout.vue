<script setup lang="ts">
import { CalendarCheck, CalendarDays, ChartNoAxesColumn, ClipboardCheck, Users } from '@lucide/vue'
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import BrandMark from '@/components/brand/BrandMark.vue'
import AccountMenu from '@/components/layout/AccountMenu.vue'
import NotificationBell from '@/components/notifications/NotificationBell.vue'
import { RouteName } from '@/router/names'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import { useSummaryStore } from '@/stores/summary'

const auth = useAuthStore()
const notifications = useNotificationsStore()
const summary = useSummaryStore()
const route = useRoute()
// Pages that fill the content area exactly (see RouteMeta.fill); the others scroll within it.
const fill = computed(() => route.meta.fill === true)

const links = computed(() => [
  ...(auth.isRequester
    ? [{ name: RouteName.MY_REQUESTS, label: 'My requests', short: 'Requests', icon: CalendarCheck, badge: null }]
    : [
        { name: RouteName.OVERVIEW, label: 'Overview', short: 'Overview', icon: ChartNoAxesColumn, badge: null },
        {
          name: RouteName.REVIEW,
          label: 'Review',
          short: 'Review',
          icon: ClipboardCheck,
          badge: summary.pendingCount || null,
        },
        { name: RouteName.EMPLOYEES, label: 'Employees', short: 'People', icon: Users, badge: null },
      ]),
  { name: RouteName.CALENDAR, label: 'Team calendar', short: 'Calendar', icon: CalendarDays, badge: null },
])

const balancePct = computed(() => {
  const b = summary.balance
  return b && b.allowance > 0 ? ((b.approvedDays + b.pendingDays) / b.allowance) * 100 : 0
})

onMounted(() => {
  notifications.start()
  void summary.refresh()
})
onUnmounted(() => notifications.stop())
// A new request or decision can change the queue size or the balance.
watch(
  () => notifications.arrivals,
  () => void summary.refresh(),
)
</script>

<template>
  <!--
    Desktop and laptop: the shell is exactly one screen tall and the document never scrolls. The sidebar stays put,
    and the content column scrolls on its own when a page is taller than the screen.
    Phones and tablets: the document scrolls as usual, under a sticky top bar and above the bottom navigation.
  -->
  <div class="min-h-dvh bg-background lg:flex lg:h-dvh lg:min-h-0 lg:overflow-hidden">
    <aside class="hidden w-62 shrink-0 flex-col border-r bg-sidebar lg:flex">
      <div class="flex h-16 items-center justify-between pr-3 pl-5">
        <RouterLink :to="{ name: auth.homeRoute }" aria-label="Shoreline, home"><BrandMark /></RouterLink>
        <NotificationBell />
      </div>
      <nav aria-label="Main" class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3">
        <RouterLink
          v-for="link in links"
          :key="link.name"
          :to="{ name: link.name }"
          class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          active-class="bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground"
        >
          <component :is="link.icon" class="size-4.5" aria-hidden="true" />
          {{ link.label }}
          <span
            v-if="link.badge"
            class="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 tabular-nums"
            :aria-label="`${link.badge} pending`"
            >{{ link.badge }}</span
          >
        </RouterLink>
      </nav>
      <RouterLink
        v-if="auth.isRequester && summary.balance"
        :to="{ name: RouteName.MY_REQUESTS }"
        class="mx-3 mb-3 block shrink-0 rounded-xl border bg-gradient-to-br from-teal-50 to-white p-4 transition-colors hover:border-teal-300 short:p-3"
      >
        <p class="text-xs font-medium text-muted-foreground">{{ summary.balance.year }} balance</p>
        <p class="mt-1 text-2xl font-bold tracking-tight tabular-nums">
          {{ summary.balance.remainingDays }}
          <span class="text-sm font-medium text-muted-foreground">of {{ summary.balance.allowance }} left</span>
        </p>
        <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200" aria-hidden="true">
          <div class="h-full rounded-full bg-teal-700" :style="{ width: `${balancePct}%` }" />
        </div>
      </RouterLink>
      <div class="shrink-0 border-t p-3"><AccountMenu /></div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col lg:min-h-0">
      <!-- Phones and tablets: a slim top bar, navigation at the bottom. -->
      <header
        class="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur lg:hidden"
      >
        <RouterLink :to="{ name: auth.homeRoute }" aria-label="Shoreline, home"><BrandMark /></RouterLink>
        <div class="ml-auto flex items-center gap-1">
          <NotificationBell />
          <AccountMenu compact />
        </div>
      </header>
      <div class="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-gutter:stable]">
        <main
          :class="[
            'mx-auto flex w-full max-w-[100rem] flex-col px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:py-7 lg:short:py-5',
            // A filling page gets the column's exact height, but never less than a usable minimum: on an
            // unusually short window the column scrolls instead of squeezing the page.
            fill && 'lg:h-full lg:min-h-[36rem]',
          ]"
        >
          <RouterView />
        </main>
      </div>
    </div>

    <nav
      aria-label="Main"
      class="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <div class="mx-auto flex max-w-lg">
        <RouterLink
          v-for="link in links"
          :key="link.name"
          :to="{ name: link.name }"
          class="relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
          active-class="text-teal-700"
        >
          <component :is="link.icon" class="size-5" aria-hidden="true" />
          {{ link.short }}
          <span
            v-if="link.badge"
            class="absolute top-1.5 left-1/2 ml-2 min-w-4 rounded-full bg-amber-500 px-1 text-center text-[10px] leading-4 font-bold text-white"
            :aria-label="`${link.badge} pending`"
            >{{ link.badge }}</span
          >
        </RouterLink>
      </div>
    </nav>
  </div>
</template>
