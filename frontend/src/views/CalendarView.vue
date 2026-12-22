<script setup lang="ts">
import { ChevronLeft, ChevronRight, Flame, Landmark } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { calendarApi } from '@/api'
import CalendarEntryDialog from '@/components/calendar/CalendarEntryDialog.vue'
import MonthView from '@/components/calendar/MonthView.vue'
import TimelineView from '@/components/calendar/TimelineView.vue'
import WeekView from '@/components/calendar/WeekView.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import ErrorAlert from '@/components/ErrorAlert.vue'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAsyncData } from '@/composables/useAsyncData'
import { BUSY_THRESHOLD, monthDaysRange, monthRange, weekRange, type CalendarViewMode } from '@/lib/calendar'
import {
  addDays,
  addMonths,
  formatDayMonth,
  formatDate,
  formatMonth,
  isValidDate,
  MAX_DATE,
  MIN_DATE,
  today,
} from '@/lib/dates'
import { queryString } from '@/lib/query'
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { useNotificationsStore } from '@/stores/notifications'
import { RequestStatus, type CalendarEntry, type IsoDate } from '@/types/api'

const route = useRoute()
const router = useRouter()

// View and date live in the URL (?view=week&date=2027-01-11): reload-safe and shareable.
const view = computed<CalendarViewMode>({
  get: () => (route.query.view === 'week' || route.query.view === 'timeline' ? route.query.view : 'month'),
  set: (v) => void router.replace({ query: { ...route.query, view: v } }),
})
const date = computed<IsoDate>(() => {
  const q = queryString(route.query.date)
  return isValidDate(q) ? q : today()
})
// A hand-edited or stale link (?date=2027-13-45) shows today and drops the bad value from the URL.
watch(
  () => route.query.date,
  (q) => {
    if (q !== undefined && queryString(q) !== date.value)
      void router.replace({ query: { ...route.query, date: undefined } })
  },
  { immediate: true },
)
const setDate = (d: IsoDate) => void router.replace({ query: { ...route.query, date: d } })

const isMonthly = computed(() => view.value !== 'week')
const range = computed(() =>
  view.value === 'month'
    ? monthRange(date.value)
    : view.value === 'timeline'
      ? monthDaysRange(date.value)
      : weekRange(date.value),
)
const period = computed(() => (isMonthly.value ? 'month' : 'week'))
const title = computed(() =>
  isMonthly.value ? formatMonth(date.value) : `${formatDayMonth(range.value.from)} – ${formatDate(range.value.to)}`,
)

// The 6-week grid can spill outside the dates the API accepts (January 2000, December 2099).
const from = computed(() => (range.value.from < MIN_DATE ? MIN_DATE : range.value.from))
const to = computed(() => (range.value.to > MAX_DATE ? MAX_DATE : range.value.to))

const { data, loading, error, reload } = useAsyncData(() => calendarApi.range(from.value, to.value))
watch([from, to], reload, { immediate: true })
// New or decided requests come with a notification; reload so the calendar shows them.
const notifications = useNotificationsStore()
watch(() => notifications.arrivals, reload)
const entries = computed(() => data.value?.entries ?? [])
// Public holidays of the shown range (metropolitan France), drawn on the day itself, never as a request.
const holidays = computed(() => data.value?.holidays ?? [])
const missingHolidayYears = computed(() => data.value?.missingHolidayYears ?? [])

// The calendar shows only these two (rejected and cancelled requests free the dates).
const LEGEND_STATUSES = [RequestStatus.APPROVED, RequestStatus.PENDING]

const selected = ref<CalendarEntry | null>(null)
const dialogOpen = ref(false)

const stepFrom = (step: number) => (isMonthly.value ? addMonths(date.value, step) : addDays(date.value, step * 7))
const canMove = (step: number) => isValidDate(stepFrom(step))
const move = (step: number) => setDate(stepFrom(step))

function select(entry: CalendarEntry) {
  selected.value = entry
  dialogOpen.value = true
}

function showWeek(d: IsoDate) {
  void router.replace({ query: { ...route.query, view: 'week', date: d } })
}
</script>

<template>
  <!-- Desktop: the calendar fills the content area (RouteMeta.fill); the grid takes whatever height is left. -->
  <div class="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:short:gap-3">
    <PageHeader title="Team calendar" description="Who is off, and when.">
      <Tabs v-model="view">
        <TabsList>
          <TabsTrigger value="month">Month</TabsTrigger>
          <TabsTrigger value="week">Week</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
        </TabsList>
      </Tabs>
    </PageHeader>

    <div class="flex flex-wrap items-center gap-2">
      <div class="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          :aria-label="`Previous ${period}`"
          :disabled="!canMove(-1)"
          @click="move(-1)"
          ><ChevronLeft
        /></Button>
        <Button variant="outline" size="sm" @click="setDate(today())">Today</Button>
        <Button variant="outline" size="icon-sm" :aria-label="`Next ${period}`" :disabled="!canMove(1)" @click="move(1)"
          ><ChevronRight
        /></Button>
      </div>
      <h2 class="ml-2 text-lg font-semibold tracking-tight" aria-live="polite">{{ title }}</h2>
      <span v-if="loading" class="text-xs text-muted-foreground">Loading…</span>
      <div class="ml-auto flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span v-for="s in LEGEND_STATUSES" :key="s" class="flex items-center gap-1.5">
          <span :class="cn('h-3 w-5 rounded', STATUS_META[s].bar)" />{{ STATUS_META[s].label }}
        </span>
        <span class="flex items-center gap-1.5"
          ><span class="h-3 w-5 rounded bg-zinc-100 ring-2 ring-teal-500/50" />You</span
        >
        <span class="flex items-center gap-1.5"
          ><span class="flex h-3 w-5 items-center justify-center rounded-sm bg-violet-100 text-violet-700"
            ><Landmark class="size-2.5" /></span
          >Public holiday</span
        >
        <span class="flex items-center gap-1.5"
          ><Flame class="size-3.5 text-rose-600" />{{ BUSY_THRESHOLD }}+ people off</span
        >
      </div>
    </div>

    <ErrorAlert v-if="error" :message="error.message" @retry="reload" />
    <p v-if="missingHolidayYears.length" class="text-sm text-muted-foreground" data-testid="missing-holidays">
      Public holidays for {{ missingHolidayYears.join(', ') }} have not been imported yet, so they are not shown.
    </p>
    <p v-else-if="data && !entries.length && !loading && view !== 'timeline'" class="text-sm text-muted-foreground">
      Nobody is off this {{ period }}.
    </p>

    <MonthView
      v-if="view === 'month'"
      class="lg:min-h-0 lg:flex-1"
      :date="date"
      :entries="entries"
      :holidays="holidays"
      @select="select"
      @show-week="showWeek"
    />
    <WeekView
      v-else-if="view === 'week'"
      class="lg:min-h-0 lg:flex-1"
      :date="date"
      :entries="entries"
      :holidays="holidays"
      @select="select"
    />
    <TimelineView
      v-else
      class="lg:max-h-full lg:min-h-0 lg:flex-initial"
      :date="date"
      :entries="entries"
      :holidays="holidays"
      @select="select"
    />

    <CalendarEntryDialog v-model:open="dialogOpen" :entry="selected" @reviewed="reload" />
  </div>
</template>
