<script setup lang="ts">
import { ArrowRight, Flame } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { calendarApi, requestsApi, statsApi } from '@/api'
import CalendarEntryDialog from '@/components/calendar/CalendarEntryDialog.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import UsageBar from '@/components/common/UsageBar.vue'
import ErrorAlert from '@/components/ErrorAlert.vue'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAsyncData } from '@/composables/useAsyncData'
import { busyDays, dateRange, daysBetween, heatRows } from '@/lib/analytics'
import { BUSY_THRESHOLD, entriesOn } from '@/lib/calendar'
import { addDays, formatDayMonth, formatLongDate, formatRange, formatWeekday, isWeekend, today } from '@/lib/dates'
import { firstName, initials } from '@/lib/people'
import { plural, pluralDays } from '@/lib/plural'
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { RouteName } from '@/router/names'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'
import { RequestStatus, type CalendarEntry } from '@/types/api'

const auth = useAuthStore()
const notifications = useNotificationsStore()

const todayDate = today()
const currentYear = Number(todayDate.slice(0, 4))
const years = [currentYear, currentYear + 1]
const year = ref(currentYear)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const greeting = computed(() => {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
})

// Three independent loads: one failing does not blank the others.
const overview = useAsyncData(() => statsApi.overview(year.value))
const AHEAD = 30
const HEAT_DAYS = 14
const upcoming = useAsyncData(() => calendarApi.range(todayDate, addDays(todayDate, AHEAD - 1)).then((r) => r.entries))
const waiting = useAsyncData(async () => {
  const page = await requestsApi.list({
    status: RequestStatus.PENDING,
    sort: 'startDate',
    order: 'asc',
    page: 1,
    pageSize: 5,
  })
  // Who else is off for each request: the same check as the review panel.
  const conflicts = await Promise.all(page.items.map((r) => requestsApi.conflicts(r.id).catch(() => [])))
  return page.items.map((r, i) => ({ ...r, conflictCount: conflicts[i]!.length }))
})

function loadAll() {
  void overview.reload()
  void upcoming.reload()
  void waiting.reload()
}
loadAll()
watch(year, () => {
  overview.data.value = null // never show one year's chart under the other year's label
  void overview.reload()
})
// A new request or decision arrives as a notification: the numbers move with it.
watch(() => notifications.arrivals, loadAll)

// ---------- Headline numbers ----------
const stats = computed(() => overview.data.value)
const oldestWaitingDays = computed(() => {
  const at = stats.value?.oldestPendingSubmittedAt
  return at ? Math.max(Math.floor((Date.now() - Date.parse(at)) / 86_400_000), 0) : null
})
const approvedInYear = computed(() => stats.value?.months.reduce((sum, m) => sum + m.approvedDays, 0) ?? null)
const pendingInYear = computed(() => stats.value?.months.reduce((sum, m) => sum + m.pendingDays, 0) ?? 0)
const aheadDates = dateRange(todayDate, AHEAD)
const crowded = computed(() => (upcoming.data.value ? busyDays(upcoming.data.value, aheadDates) : null))

// ---------- Days per month ----------
const chartMax = computed(() => Math.max(...(stats.value?.months.map((m) => m.approvedDays + m.pendingDays) ?? [0]), 1))
const isThisMonth = (month: number) => year.value === currentYear && month === Number(todayDate.slice(5, 7))

// ---------- Who's off, next two weeks ----------
const heatDates = dateRange(todayDate, HEAT_DAYS)
const rows = computed(() => (upcoming.data.value ? heatRows(upcoming.data.value, heatDates) : []))
const offCount = computed(() =>
  heatDates.map((d) => (upcoming.data.value ? entriesOn(d, upcoming.data.value).length : 0)),
)

const selected = ref<CalendarEntry | null>(null)
const entryOpen = ref(false)
function openEntry(entry: CalendarEntry) {
  selected.value = entry
  entryOpen.value = true
}
</script>

<template>
  <!--
    A dashboard, so it may be taller than the screen: it scrolls inside the content area, never the whole window.
    The grid follows the room it actually has (a size container), not the window: 1024px laptops lose 250px to
    the sidebar.
  -->
  <div class="@container space-y-6 lg:short:space-y-5">
    <PageHeader :eyebrow="formatLongDate(todayDate)" :title="`${greeting}, ${firstName(auth.user?.fullName)}`">
      <Button as-child>
        <RouterLink :to="{ name: RouteName.REVIEW }">Open review queue <ArrowRight /></RouterLink>
      </Button>
    </PageHeader>

    <ErrorAlert v-if="overview.error.value" :message="overview.error.value.message" @retry="overview.reload" />

    <section class="grid grid-cols-2 gap-3 sm:gap-4 @[42rem]:grid-cols-4" aria-label="Headline numbers">
      <StatCard
        label="Pending review"
        :value="stats ? stats.pendingCount : null"
        :note="
          !stats
            ? undefined
            : stats.pendingCount === 0
              ? 'The queue is clear'
              : oldestWaitingDays
                ? `Oldest waiting ${plural(oldestWaitingDays, 'day')}`
                : 'Oldest arrived today'
        "
        :tone="stats && stats.pendingCount ? 'warning' : 'good'"
      />
      <StatCard
        label="Off today"
        :value="stats ? stats.offToday.length : null"
        :note="
          stats
            ? stats.offToday.length
              ? stats.offToday.map((p) => p.userName).join(', ')
              : 'Everyone is in'
            : undefined
        "
      />
      <StatCard
        :label="`Days approved`"
        :value="approvedInYear"
        :note="stats ? `In ${year} · ${pendingInYear} more pending` : undefined"
        tone="good"
      />
      <StatCard
        label="Crowded days ahead"
        :value="crowded ? crowded.length : null"
        :note="
          crowded
            ? crowded.length
              ? `${BUSY_THRESHOLD}+ people off · first ${formatDayMonth(crowded[0]!)}`
              : `None in the next ${AHEAD} days`
            : undefined
        "
        :tone="crowded && crowded.length ? 'danger' : 'default'"
      />
    </section>

    <!--
      Narrow: one column. Medium (a 1024px laptop): the two charts full width, the two lists side by side.
      Wide: each chart with a list beside it.
    -->
    <div class="grid grid-cols-1 gap-4 @[42rem]:grid-cols-2 @[58rem]:grid-cols-5">
      <section
        class="min-w-0 rounded-xl border bg-card p-5 @[42rem]:col-span-2 @[58rem]:col-span-3"
        aria-labelledby="per-month"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="per-month" class="text-base font-semibold">Vacation days per month</h2>
            <p class="text-sm text-muted-foreground">Working days across the team</p>
          </div>
          <div class="flex items-center gap-4">
            <div class="hidden gap-3 text-xs text-muted-foreground sm:flex">
              <span class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-teal-700" />Approved</span>
              <span class="flex items-center gap-1.5"
                ><span
                  class="size-2.5 rounded-sm border-[1.5px] border-dashed border-amber-600 bg-amber-50"
                />Pending</span
              >
            </div>
            <div class="flex rounded-lg bg-muted p-0.5 text-xs" role="group" aria-label="Year">
              <button
                v-for="y in years"
                :key="y"
                type="button"
                :class="[
                  'rounded-md px-2.5 py-1',
                  y === year ? 'bg-background font-semibold shadow-sm' : 'text-muted-foreground',
                ]"
                :aria-pressed="y === year"
                @click="year = y"
              >
                {{ y }}
              </button>
            </div>
          </div>
        </div>

        <div v-if="!stats" class="mt-6 flex h-40 items-end gap-2 sm:h-56 lg:short:h-44">
          <Skeleton v-for="i in 12" :key="i" class="flex-1" :style="{ height: `${20 + ((i * 37) % 70)}%` }" />
        </div>
        <div v-else class="mt-6">
          <div class="flex h-40 items-end gap-1.5 border-b sm:h-56 sm:gap-2.5 lg:short:h-44">
            <div
              v-for="m in stats.months"
              :key="m.month"
              class="group flex h-full flex-1 flex-col justify-end"
              :title="`${MONTHS[m.month - 1]}: ${m.approvedDays} approved, ${m.pendingDays} pending`"
            >
              <span class="sr-only"
                >{{ MONTHS[m.month - 1] }}: {{ m.approvedDays }} approved, {{ m.pendingDays }} pending</span
              >
              <span
                v-if="m.approvedDays + m.pendingDays"
                class="mb-1 text-center text-[11px] font-semibold text-zinc-700 tabular-nums"
                aria-hidden="true"
                >{{ m.approvedDays + m.pendingDays }}</span
              >
              <span
                v-if="m.pendingDays"
                class="rounded-t border-[1.5px] border-b-0 border-dashed border-amber-600 bg-amber-50 transition-[height] duration-700"
                :style="{ height: `${(m.pendingDays / chartMax) * 85}%` }"
                aria-hidden="true"
              />
              <span
                :class="[
                  'bg-teal-700 transition-[height] duration-700 group-hover:bg-teal-800',
                  !m.pendingDays && 'rounded-t',
                ]"
                :style="{ height: `${(m.approvedDays / chartMax) * 85}%` }"
                aria-hidden="true"
              />
            </div>
          </div>
          <div class="mt-2 flex gap-1.5 text-[11px] text-muted-foreground sm:gap-2.5" aria-hidden="true">
            <span
              v-for="m in stats.months"
              :key="m.month"
              :class="['flex-1 text-center', isThisMonth(m.month) && 'font-semibold text-teal-700']"
              ><span class="sm:hidden">{{ MONTHS[m.month - 1]![0] }}</span
              ><span class="max-sm:hidden">{{ MONTHS[m.month - 1] }}</span></span
            >
          </div>
        </div>
      </section>

      <!-- A long team scrolls inside the card instead of stretching the dashboard. -->
      <section
        class="flex min-w-0 flex-col rounded-xl border bg-card p-5 @[58rem]:col-span-2"
        aria-labelledby="allowance"
      >
        <h2 id="allowance" class="text-base font-semibold">Allowance used</h2>
        <p class="text-sm text-muted-foreground">Per person in {{ year }} · approved, pending, left</p>
        <div v-if="!stats" class="mt-5 space-y-5"><Skeleton v-for="i in 5" :key="i" class="h-8 w-full" /></div>
        <p v-else-if="!stats.people.length" class="mt-6 text-sm text-muted-foreground">No active employees yet.</p>
        <ul v-else class="-mr-2 mt-5 max-h-[26rem] space-y-4 overflow-y-auto pr-2" data-testid="allowance-list">
          <li v-for="p in stats.people" :key="p.userId" class="space-y-1.5">
            <div class="flex justify-between gap-3 text-sm">
              <span class="truncate font-medium">{{ p.fullName }}</span>
              <span class="shrink-0 text-muted-foreground tabular-nums"
                >{{ p.remainingDays }} of {{ p.allowance }} left</span
              >
            </div>
            <UsageBar :approved="p.approvedDays" :pending="p.pendingDays" :allowance="p.allowance" size="md" />
          </li>
        </ul>
      </section>

      <section
        class="min-w-0 rounded-xl border bg-card p-5 @[42rem]:order-4 @[42rem]:col-span-2 @[58rem]:order-none @[58rem]:col-span-3"
        aria-labelledby="whos-off"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="whos-off" class="text-base font-semibold">Who's off · next two weeks</h2>
            <p class="text-sm text-muted-foreground">
              Select a block to see the request. <Flame class="inline size-3.5 text-rose-600" /> marks
              {{ BUSY_THRESHOLD }}+ people off.
            </p>
          </div>
          <RouterLink :to="{ name: RouteName.CALENDAR }" class="text-sm font-medium text-teal-700 hover:underline"
            >Open calendar</RouterLink
          >
        </div>
        <ErrorAlert
          v-if="upcoming.error.value"
          class="mt-4"
          :message="upcoming.error.value.message"
          @retry="upcoming.reload"
        />
        <div v-else-if="!upcoming.data.value" class="mt-5 space-y-2">
          <Skeleton v-for="i in 4" :key="i" class="h-6 w-full" />
        </div>
        <p v-else-if="!rows.length" class="mt-6 text-sm text-muted-foreground">Nobody is off in the next two weeks.</p>
        <div v-else class="mt-5 overflow-x-auto">
          <div class="grid min-w-[520px] grid-cols-[96px_repeat(14,minmax(0,1fr))] gap-1">
            <span />
            <span
              v-for="d in heatDates"
              :key="d"
              :class="[
                'text-center text-[10px] leading-tight',
                isWeekend(d) ? 'text-zinc-400' : 'text-muted-foreground',
              ]"
              >{{ formatWeekday(d) }}<br />{{ Number(d.slice(8)) }}</span
            >
            <template v-for="row in rows" :key="row.userId">
              <span class="truncate pr-2 text-sm font-medium">{{ row.userName }}</span>
              <template v-for="(cell, i) in row.cells" :key="i">
                <button
                  v-if="cell"
                  type="button"
                  :class="
                    cn('h-6 rounded-[5px]', STATUS_META[cell.status].bar, isWeekend(heatDates[i]!) && 'opacity-35')
                  "
                  :aria-label="`${row.userName}, ${formatLongDate(heatDates[i]!)}: ${STATUS_META[cell.status].label}`"
                  @click="openEntry(cell)"
                />
                <span
                  v-else
                  :class="[
                    'h-6 rounded-[5px]',
                    isWeekend(heatDates[i]!) ? 'bg-zinc-100' : 'border border-zinc-100 bg-zinc-50',
                  ]"
                />
              </template>
            </template>
            <span class="pt-1 text-xs text-muted-foreground">People off</span>
            <span
              v-for="(n, i) in offCount"
              :key="`n${i}`"
              :class="[
                'flex items-center justify-center gap-0.5 pt-1 text-xs font-semibold tabular-nums',
                n >= BUSY_THRESHOLD && !isWeekend(heatDates[i]!) ? 'text-rose-700' : 'text-zinc-600',
              ]"
              >{{ n || '·' }}<Flame v-if="n >= BUSY_THRESHOLD && !isWeekend(heatDates[i]!)" class="size-3"
            /></span>
          </div>
        </div>
      </section>

      <section class="min-w-0 rounded-xl border bg-card p-5 @[58rem]:col-span-2" aria-labelledby="waiting">
        <div class="flex items-center justify-between">
          <h2 id="waiting" class="text-base font-semibold">Waiting for you</h2>
          <RouterLink
            v-if="stats && stats.pendingCount"
            :to="{ name: RouteName.REVIEW }"
            class="text-sm font-medium text-teal-700 hover:underline"
            >All {{ stats.pendingCount }}</RouterLink
          >
        </div>
        <p class="text-sm text-muted-foreground">Soonest dates first</p>
        <ErrorAlert
          v-if="waiting.error.value"
          class="mt-4"
          :message="waiting.error.value.message"
          @retry="waiting.reload"
        />
        <div v-else-if="!waiting.data.value" class="mt-4 space-y-3">
          <Skeleton v-for="i in 3" :key="i" class="h-12 w-full" />
        </div>
        <p v-else-if="!waiting.data.value.length" class="mt-6 text-sm text-muted-foreground">
          Nothing to review. Enjoy the calm.
        </p>
        <ul v-else class="mt-3 divide-y">
          <li v-for="r in waiting.data.value" :key="r.id" class="flex items-center gap-3 py-3">
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-700"
              aria-hidden="true"
              >{{ initials(r.user?.fullName) }}</span
            >
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold">{{ r.user?.fullName }}</p>
              <p class="truncate text-[13px] text-muted-foreground">
                {{ formatRange(r.startDate, r.endDate) }} · {{ pluralDays(r.workingDays) }}
                <template v-if="daysBetween(todayDate, r.startDate) >= 0"
                  >· in {{ plural(daysBetween(todayDate, r.startDate), 'day') }}</template
                >
              </p>
            </div>
            <span
              v-if="r.conflictCount"
              class="hidden shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800 sm:inline"
              >Overlap</span
            >
            <Button size="sm" variant="outline" as-child>
              <RouterLink :to="{ name: RouteName.REVIEW, query: { open: r.id } }">Review</RouterLink>
            </Button>
          </li>
        </ul>
      </section>
    </div>

    <CalendarEntryDialog v-model:open="entryOpen" :entry="selected" @reviewed="loadAll" />
  </div>
</template>
