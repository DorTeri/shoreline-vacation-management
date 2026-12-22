<script setup lang="ts">
import { Flame, Landmark } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { buildMonthGrid, isBusy } from '@/lib/calendar'
import { formatLongDate } from '@/lib/dates'
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { CalendarEntry, IsoDate, PublicHoliday } from '@/types/api'
import CalendarChip from './CalendarChip.vue'

const props = defineProps<{ date: IsoDate; entries: CalendarEntry[]; holidays: PublicHoliday[] }>()
const emit = defineEmits<{ select: [CalendarEntry]; showWeek: [IsoDate] }>()

const MAX_VISIBLE = 3
const MAX_DOTS = 4
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const weeks = computed(() => buildMonthGrid(props.date, props.entries))
const holidayOn = computed(() => new Map(props.holidays.map((h) => [h.date, h.name])))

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
  <div class="space-y-3">
    <div class="overflow-hidden rounded-xl border bg-card">
      <div class="grid grid-cols-7 border-b bg-muted/50 text-xs font-medium text-muted-foreground">
        <div v-for="d in WEEKDAYS" :key="d" class="px-1 py-2 text-center sm:px-2 sm:text-left">{{ d }}</div>
      </div>
      <div v-for="(week, i) in weeks" :key="i" class="grid grid-cols-7 border-b last:border-b-0">
        <div
          v-for="day in week"
          :key="day.date"
          :class="
            cn(
              'relative min-h-14 space-y-1 border-r p-1 last:border-r-0 sm:min-h-28 sm:p-1.5',
              isBusy(day) && day.inMonth && 'bg-rose-50/40',
              !day.inMonth && 'bg-muted/40 text-muted-foreground',
              day.isWeekend && day.inMonth && 'bg-muted/20',
              holidayOn.has(day.date) && 'bg-violet-50/70',
            )
          "
          :data-holiday="holidayOn.get(day.date)"
        >
          <div class="flex items-center justify-between">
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
          </div>

          <p
            v-if="holidayOn.has(day.date)"
            class="flex items-center gap-1 text-[11px] leading-tight font-medium text-violet-800"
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

          <!-- Tablets and up -->
          <div class="hidden space-y-1 sm:block">
            <CalendarChip
              v-for="entry in day.entries.slice(0, MAX_VISIBLE)"
              :key="entry.id"
              :entry="entry"
              @select="emit('select', $event)"
            />
            <button
              v-if="day.entries.length > MAX_VISIBLE"
              type="button"
              class="w-full rounded px-1.5 text-left text-xs text-muted-foreground hover:bg-muted"
              @click="emit('showWeek', day.date)"
            >
              +{{ day.entries.length - MAX_VISIBLE }} more
            </button>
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
