<script setup lang="ts">
import { Flame, Landmark } from '@lucide/vue'
import { computed } from 'vue'
import { buildWeekGrid, isBusy } from '@/lib/calendar'
import { formatDayMonth, formatWeekday } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { CalendarEntry, IsoDate, PublicHoliday } from '@/types/api'
import CalendarChip from './CalendarChip.vue'

const props = defineProps<{ date: IsoDate; entries: CalendarEntry[]; holidays: PublicHoliday[] }>()
const emit = defineEmits<{ select: [CalendarEntry] }>()

const days = computed(() => buildWeekGrid(props.date, props.entries))
const holidayOn = computed(() => new Map(props.holidays.map((h) => [h.date, h.name])))
</script>

<template>
  <!--
    Phones: one row per day, stacked. Tablets and up: seven columns. Desktop: the columns take the height the page
    gives them, and a day with more people than fit scrolls inside its own column.
  -->
  <div class="grid grid-cols-1 overflow-hidden rounded-xl border bg-card sm:grid-cols-7 lg:grid-rows-[minmax(0,1fr)]">
    <div
      v-for="day in days"
      :key="day.date"
      :class="
        cn(
          'flex min-w-0 flex-col border-b last:border-b-0 sm:min-h-80 sm:border-r sm:border-b-0 sm:last:border-r-0 lg:min-h-0',
          day.isWeekend && 'bg-muted/30',
          holidayOn.has(day.date) && 'bg-violet-50/70',
        )
      "
      :data-holiday="holidayOn.get(day.date)"
    >
      <div
        :class="
          cn(
            'flex shrink-0 items-baseline gap-2 border-b px-2 py-2 sm:block sm:text-center',
            day.isToday && 'bg-primary text-primary-foreground',
          )
        "
        :aria-current="day.isToday ? 'date' : undefined"
      >
        <p class="text-xs uppercase opacity-80">{{ formatWeekday(day.date) }}</p>
        <p class="text-sm font-semibold">{{ formatDayMonth(day.date) }}</p>
      </div>
      <div class="space-y-1 p-1.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <p
          v-if="holidayOn.has(day.date)"
          class="flex items-center gap-1.5 rounded-md bg-violet-100/80 px-1.5 py-1 text-xs font-medium text-violet-900"
        >
          <Landmark class="size-3.5 shrink-0" aria-hidden="true" />
          <span><span class="sr-only">Public holiday: </span>{{ holidayOn.get(day.date) }}</span>
        </p>
        <p v-if="isBusy(day)" class="flex items-center gap-1 text-[11px] font-medium text-rose-600">
          <Flame class="size-3" />{{ day.entries.length }} people off
        </p>
        <CalendarChip v-for="entry in day.entries" :key="entry.id" :entry="entry" @select="emit('select', $event)" />
        <p
          v-if="!day.entries.length && !holidayOn.has(day.date)"
          class="pt-2 text-center text-xs text-muted-foreground"
        >
          —
        </p>
      </div>
    </div>
  </div>
</template>
