<script setup lang="ts">
import { ChevronLeft, ChevronRight, Flame } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { calendarApi } from '@/api'
import CalendarEntryDialog from '@/components/calendar/CalendarEntryDialog.vue'
import MonthView from '@/components/calendar/MonthView.vue'
import WeekView from '@/components/calendar/WeekView.vue'
import ErrorAlert from '@/components/ErrorAlert.vue'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAsyncData } from '@/composables/useAsyncData'
import { BUSY_THRESHOLD, monthRange, weekRange, type CalendarViewMode } from '@/lib/calendar'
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
  get: () => (route.query.view === 'week' ? 'week' : 'month'),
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

const range = computed(() => (view.value === 'month' ? monthRange(date.value) : weekRange(date.value)))
const title = computed(() =>
  view.value === 'month'
    ? formatMonth(date.value)
    : `${formatDayMonth(range.value.from)} – ${formatDate(range.value.to)}`,
)

// The 6-week grid can spill outside the dates the API accepts (January 2000, December 2099).
const from = computed(() => (range.value.from < MIN_DATE ? MIN_DATE : range.value.from))
const to = computed(() => (range.value.to > MAX_DATE ? MAX_DATE : range.value.to))

const { data, loading, error, reload } = useAsyncData(() => calendarApi.range(from.value, to.value))
watch([from, to], reload, { immediate: true })
// New or decided requests come with a notification; reload so the calendar shows them.
const notifications = useNotificationsStore()
watch(() => notifications.arrivals, reload)
const entries = computed(() => data.value ?? [])

// The calendar shows only these two (rejected and cancelled requests free the dates).
const LEGEND_STATUSES = [RequestStatus.APPROVED, RequestStatus.PENDING]

const selected = ref<CalendarEntry | null>(null)
const dialogOpen = ref(false)

const stepFrom = (step: number) =>
  view.value === 'month' ? addMonths(date.value, step) : addDays(date.value, step * 7)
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
  <div class="space-y-4">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Team calendar</h1>
        <p class="text-sm text-muted-foreground">Who is off, and when.</p>
      </div>
      <Tabs v-model="view">
        <TabsList>
          <TabsTrigger value="month">Month</TabsTrigger>
          <TabsTrigger value="week">Week</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon-sm"
        :aria-label="`Previous ${view}`"
        :disabled="!canMove(-1)"
        @click="move(-1)"
        ><ChevronLeft
      /></Button>
      <Button variant="outline" size="icon-sm" :aria-label="`Next ${view}`" :disabled="!canMove(1)" @click="move(1)"
        ><ChevronRight
      /></Button>
      <Button variant="outline" size="sm" @click="setDate(today())">Today</Button>
      <h2 class="ml-2 text-lg font-medium" aria-live="polite">{{ title }}</h2>
      <span v-if="loading" class="text-xs text-muted-foreground">Loading…</span>
      <div class="ml-auto flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span v-for="s in LEGEND_STATUSES" :key="s" class="flex items-center gap-1.5">
          <span :class="cn('h-3 w-5 rounded', STATUS_META[s].chip)" />{{ STATUS_META[s].label }}
        </span>
        <span class="flex items-center gap-1.5"><span class="h-3 w-5 rounded ring-2 ring-blue-500/60" />You</span>
        <span class="flex items-center gap-1.5"
          ><Flame class="size-3.5 text-orange-600" />{{ BUSY_THRESHOLD }}+ people off</span
        >
      </div>
    </div>

    <ErrorAlert v-if="error" :message="error.message" @retry="reload" />
    <p v-else-if="data && !entries.length && !loading" class="text-sm text-muted-foreground">
      Nobody is off this {{ view }}.
    </p>

    <MonthView v-if="view === 'month'" :date="date" :entries="entries" @select="select" @show-week="showWeek" />
    <WeekView v-else :date="date" :entries="entries" @select="select" />

    <CalendarEntryDialog v-model:open="dialogOpen" :entry="selected" @reviewed="reload" />
  </div>
</template>
