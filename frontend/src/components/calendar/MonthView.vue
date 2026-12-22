<script setup lang="ts">
import { Flame, Landmark } from '@lucide/vue'
import { useResizeObserver } from '@vueuse/core'
import { computed, nextTick, ref, watch } from 'vue'
import { buildMonthGrid, chipCapacity, isBusy, splitDayEntries } from '@/lib/calendar'
import { formatLongDate } from '@/lib/dates'
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { CalendarEntry, IsoDate, PublicHoliday } from '@/types/api'
import CalendarChip from './CalendarChip.vue'
import DayOverflow from './DayOverflow.vue'

const props = defineProps<{ date: IsoDate; entries: CalendarEntry[]; holidays: PublicHoliday[] }>()
const emit = defineEmits<{ select: [CalendarEntry]; showWeek: [IsoDate] }>()

const MAX_DOTS = 4
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
// Only the weeks that hold days of this month: four, five or six rows.
const weeks = computed(() => buildMonthGrid(props.date, props.entries).filter((week) => week.some((d) => d.inMonth)))
const holidayOn = computed(() => new Map(props.holidays.map((h) => [h.date, h.name])))

// Desktop: the rows share the height the page gives them. Tablets: each row is 7.25rem. Either way a cell
// never grows: it shows the names that fit and a "+N more" that lists the rest.
const body = ref<HTMLElement | null>(null)
const cellHeight = ref(116)
function measure() {
  const row = body.value?.firstElementChild
  if (row) cellHeight.value = row.getBoundingClientRect().height
}
useResizeObserver(body, measure)
watch(
  () => weeks.value.length,
  () => void nextTick(measure),
)
const layout = computed(
  () =>
    new Map(
      weeks.value.flat().map((day) => {
        const capacity = chipCapacity(cellHeight.value, holidayOn.value.has(day.date))
        return [day.date, { capacity, ...splitDayEntries(day.entries, capacity) }]
      }),
    ),
)
const cell = (date: IsoDate) => layout.value.get(date) ?? { capacity: 0, shown: [], hidden: 0 }

// Phones: a cell is too narrow for names, so it shows one coloured dot per person
// and tapping the day lists that day's people under the grid.
const selectedDate = ref<IsoDate | null>(null)
const selectedDay = computed(() => weeks.value.flat().find((d) => d.date === selectedDate.value) ?? null)
watch(
  () => props.date.slice(0, 7),
  () => (selectedDate.value = null),
)
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card">
      <div class="grid shrink-0 grid-cols-7 border-b bg-muted/50 text-xs font-medium text-muted-foreground">
        <div v-for="d in WEEKDAYS" :key="d" class="px-1 py-2 text-center sm:px-2 sm:text-left">{{ d }}</div>
      </div>
      <div ref="body" class="flex min-h-0 flex-1 flex-col" :data-weeks="weeks.length">
        <div
          v-for="(week, i) in weeks"
          :key="i"
          class="grid min-h-14 grid-cols-7 border-b last:border-b-0 sm:h-29 sm:min-h-0 lg:h-auto lg:flex-1 lg:basis-0"
        >
          <div
            v-for="day in week"
            :key="day.date"
            :class="
              cn(
                'relative flex min-w-0 flex-col gap-1 overflow-hidden border-r p-1 last:border-r-0 sm:p-1.5',
                isBusy(day) && day.inMonth && 'bg-rose-50/40',
                !day.inMonth && 'bg-muted/40 text-muted-foreground',
                day.isWeekend && day.inMonth && 'bg-muted/20',
                holidayOn.has(day.date) && 'bg-violet-50/70',
              )
            "
            :data-holiday="holidayOn.get(day.date)"
          >
            <div class="flex shrink-0 items-center justify-between gap-1">
              <span
                :class="
                  cn(
                    'flex size-6 items-center justify-center rounded-full text-xs',
                    day.isToday && 'bg-teal-700 font-semibold text-white',
                  )
                "
                :aria-current="day.isToday ? 'date' : undefined"
              >
                {{ day.dayNumber }}
              </span>
              <span
                v-if="isBusy(day)"
                class="hidden items-center gap-0.5 text-[10px] font-medium text-rose-600 sm:flex"
                :title="`${day.entries.length} people off`"
              >
                <Flame class="size-3" />{{ day.entries.length }}
              </span>
              <!-- Only the day number fits: the names are one tap away. -->
              <span v-if="cell(day.date).capacity === 0 && day.entries.length" class="ml-auto hidden sm:inline-flex">
                <DayOverflow
                  compact
                  :date="day.date"
                  :entries="day.entries"
                  :hidden="day.entries.length"
                  :holiday="holidayOn.get(day.date)"
                  @select="emit('select', $event)"
                  @show-week="emit('showWeek', $event)"
                />
              </span>
            </div>

            <p
              v-if="holidayOn.has(day.date)"
              class="flex shrink-0 items-center gap-1 text-[11px] leading-tight font-medium text-violet-800"
              :title="`Public holiday: ${holidayOn.get(day.date)}`"
            >
              <Landmark class="size-3 shrink-0" aria-hidden="true" />
              <span class="sr-only">Public holiday: </span>
              <span class="hidden truncate sm:inline">{{ holidayOn.get(day.date) }}</span>
            </p>

            <!-- Phones: the ::after stretches the tap target over the whole cell, day number included -->
            <button
              type="button"
              :class="
                cn(
                  'flex min-h-5 w-full flex-wrap content-start gap-1 rounded after:absolute after:inset-0 sm:hidden',
                  selectedDate === day.date && 'ring-2 ring-primary/60',
                )
              "
              :aria-label="`${formatLongDate(day.date)}${holidayOn.has(day.date) ? ` (public holiday: ${holidayOn.get(day.date)})` : ''}: ${day.entries.length} ${day.entries.length === 1 ? 'person' : 'people'} off`"
              :aria-pressed="selectedDate === day.date"
              @click="selectedDate = day.date"
            >
              <span
                v-for="entry in day.entries.slice(0, MAX_DOTS)"
                :key="entry.id"
                :class="cn('size-2 rounded-full', STATUS_META[entry.status].dot)"
              />
              <span v-if="day.entries.length > MAX_DOTS" class="text-[10px] leading-none text-muted-foreground"
                >+{{ day.entries.length - MAX_DOTS }}</span
              >
            </button>

            <!-- Tablets and up: the names that fit, then "+N more" for the rest of a busy day. -->
            <div class="hidden min-h-0 flex-col gap-1 sm:flex">
              <CalendarChip
                v-for="entry in cell(day.date).shown"
                :key="entry.id"
                :entry="entry"
                @select="emit('select', $event)"
              />
              <DayOverflow
                v-if="cell(day.date).hidden && cell(day.date).capacity > 0"
                :date="day.date"
                :entries="day.entries"
                :hidden="cell(day.date).hidden"
                :holiday="holidayOn.get(day.date)"
                @select="emit('select', $event)"
                @show-week="emit('showWeek', $event)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <section class="rounded-xl border bg-card p-3 sm:hidden" aria-live="polite">
      <template v-if="selectedDay">
        <h3 class="mb-2 text-sm font-medium">{{ formatLongDate(selectedDay.date) }}</h3>
        <p
          v-if="holidayOn.has(selectedDay.date)"
          class="mb-2 flex items-center gap-1.5 rounded-md bg-violet-50 px-2 py-1 text-sm text-violet-900"
        >
          <Landmark class="size-3.5" aria-hidden="true" />Public holiday: {{ holidayOn.get(selectedDay.date) }}
        </p>
        <div v-if="selectedDay.entries.length" class="space-y-1">
          <CalendarChip
            v-for="entry in selectedDay.entries"
            :key="entry.id"
            :entry="entry"
            @select="emit('select', $event)"
          />
        </div>
        <p v-else class="text-sm text-muted-foreground">Nobody is off.</p>
      </template>
      <p v-else class="text-sm text-muted-foreground">Tap a day to see who is off.</p>
    </section>
  </div>
</template>
