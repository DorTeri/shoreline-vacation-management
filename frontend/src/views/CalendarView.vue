<script setup lang="ts">
import { ChevronLeft, ChevronRight, Flame } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { calendarApi } from '@/api'
import { toApiError } from '@/api/http'
import CalendarEntryDialog from '@/components/calendar/CalendarEntryDialog.vue'
import MonthView from '@/components/calendar/MonthView.vue'
import WeekView from '@/components/calendar/WeekView.vue'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BUSY_THRESHOLD, monthRange, weekRange, type CalendarViewMode } from '@/lib/calendar'
import { addDays, addMonths, formatDayMonth, formatDate, formatMonth, isValidDate, isWeekend, MAX_DATE, MIN_DATE, today } from '@/lib/dates'
import { queryString } from '@/lib/query'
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
    if (q !== undefined && queryString(q) !== date.value) void router.replace({ query: { ...route.query, date: undefined } })
  },
  { immediate: true },
)
const setDate = (d: IsoDate) => void router.replace({ query: { ...route.query, date: d } })

const range = computed(() => (view.value === 'month' ? monthRange(date.value) : weekRange(date.value)))
const title = computed(() =>
  view.value === 'month' ? formatMonth(date.value) : `${formatDayMonth(range.value.from)} – ${formatDate(range.value.to)}`,
)

const entries = ref<CalendarEntry[]>([])
const loading = ref(false)
const selected = ref<CalendarEntry | null>(null)
const dialogOpen = ref(false)

async function load() {
  loading.value = true
  try {
    // The 6-week grid can spill outside the dates the API accepts (January 2000, December 2099).
    const from = range.value.from < MIN_DATE ? MIN_DATE : range.value.from
    const to = range.value.to > MAX_DATE ? MAX_DATE : range.value.to
    entries.value = await calendarApi.range(from, to)
  } catch (e) {
    toast.error(toApiError(e).message)
  } finally {
    loading.value = false
  }
}
watch(range, load, { immediate: true, deep: true })

const stepFrom = (step: number) => (view.value === 'month' ? addMonths(date.value, step) : addDays(date.value, step * 7))
const canMove = (step: number) => isValidDate(stepFrom(step))
const move = (step: number) => setDate(stepFrom(step))

function select(entry: CalendarEntry) {
  selected.value = entry
  dialogOpen.value = true
}

function showWeek(d: IsoDate) {
  void router.replace({ query: { ...route.query, view: 'week', date: d } })
}

const offToday = computed(() => (isWeekend(today()) ? [] : entries.value.filter((e) => e.startDate <= today() && today() <= e.endDate && e.status === RequestStatus.APPROVED)))
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Team calendar</h1>
        <p class="text-sm text-muted-foreground">
          Who is off, and when.
          <template v-if="offToday.length">Today: {{ offToday.map((e) => e.userName).join(', ') }}.</template>
        </p>
      </div>
      <Tabs v-model="view">
        <TabsList>
          <TabsTrigger value="month">Month</TabsTrigger>
          <TabsTrigger value="week">Week</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon-sm" :aria-label="`Previous ${view}`" :disabled="!canMove(-1)" @click="move(-1)"><ChevronLeft /></Button>
      <Button variant="outline" size="icon-sm" :aria-label="`Next ${view}`" :disabled="!canMove(1)" @click="move(1)"><ChevronRight /></Button>
      <Button variant="outline" size="sm" @click="setDate(today())">Today</Button>
      <h2 class="ml-2 text-lg font-medium" aria-live="polite">{{ title }}</h2>
      <span v-if="loading" class="text-xs text-muted-foreground">Loading…</span>
      <div class="ml-auto flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span class="flex items-center gap-1.5"><span class="h-3 w-5 rounded bg-emerald-600" />Approved</span>
        <span class="flex items-center gap-1.5"><span class="h-3 w-5 rounded border border-dashed border-amber-400 bg-amber-50" />Pending</span>
        <span class="flex items-center gap-1.5"><span class="h-3 w-5 rounded ring-2 ring-blue-500/60" />You</span>
        <span class="flex items-center gap-1.5"><Flame class="size-3.5 text-orange-600" />{{ BUSY_THRESHOLD }}+ people off</span>
      </div>
    </div>

    <MonthView v-if="view === 'month'" :date="date" :entries="entries" @select="select" @show-week="showWeek" />
    <WeekView v-else :date="date" :entries="entries" @select="select" />

    <CalendarEntryDialog v-model:open="dialogOpen" :entry="selected" @reviewed="load" />
  </div>
</template>
