<script setup lang="ts">
import { Flame } from '@lucide/vue'
import { computed } from 'vue'
import { buildWeekGrid, isBusy } from '@/lib/calendar'
import { formatDayMonth, formatWeekday } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { CalendarEntry, IsoDate } from '@/types/api'
import CalendarChip from './CalendarChip.vue'

const props = defineProps<{ date: IsoDate; entries: CalendarEntry[] }>()
const emit = defineEmits<{ select: [CalendarEntry] }>()

const days = computed(() => buildWeekGrid(props.date, props.entries))
</script>

<template>
  <!-- Phones: one row per day, stacked. Tablets and up: seven columns. -->
  <div class="grid grid-cols-1 overflow-hidden rounded-lg border bg-background sm:grid-cols-7">
    <div
      v-for="day in days"
      :key="day.date"
      :class="
        cn(
          'border-b last:border-b-0 sm:min-h-80 sm:border-r sm:border-b-0 sm:last:border-r-0',
          day.isWeekend && 'bg-muted/30',
        )
      "
    >
      <div
        :class="
          cn(
            'flex items-baseline gap-2 border-b px-2 py-2 sm:block sm:text-center',
            day.isToday && 'bg-primary text-primary-foreground',
          )
        "
        :aria-current="day.isToday ? 'date' : undefined"
      >
        <p class="text-xs uppercase opacity-80">{{ formatWeekday(day.date) }}</p>
        <p class="text-sm font-semibold">{{ formatDayMonth(day.date) }}</p>
      </div>
      <div class="space-y-1 p-1.5">
        <p v-if="isBusy(day)" class="flex items-center gap-1 text-[11px] font-medium text-orange-600">
          <Flame class="size-3" />{{ day.entries.length }} people off
        </p>
        <CalendarChip v-for="entry in day.entries" :key="entry.id" :entry="entry" @select="emit('select', $event)" />
        <p v-if="!day.entries.length" class="pt-2 text-center text-xs text-muted-foreground">—</p>
      </div>
    </div>
  </div>
</template>
