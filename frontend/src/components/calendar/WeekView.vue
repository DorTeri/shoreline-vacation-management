<script setup lang="ts">
import { Flame } from '@lucide/vue'
import { computed } from 'vue'
import { buildWeekGrid, isBusy } from '@/composables/calendarGrid'
import { formatDayMonth } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { CalendarEntry, IsoDate } from '@/types/api'
import CalendarChip from './CalendarChip.vue'

const props = defineProps<{ date: IsoDate; entries: CalendarEntry[] }>()
const emit = defineEmits<{ select: [CalendarEntry] }>()

const days = computed(() => buildWeekGrid(props.date, props.entries))
const weekdayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
</script>

<template>
  <div class="grid grid-cols-7 overflow-hidden rounded-lg border bg-background">
    <div v-for="day in days" :key="day.date" :class="cn('min-h-80 border-r last:border-r-0', day.isWeekend && 'bg-muted/30')">
      <div :class="cn('border-b px-2 py-2 text-center', day.isToday && 'bg-primary text-primary-foreground')" :aria-current="day.isToday ? 'date' : undefined">
        <p class="text-xs uppercase opacity-80">{{ weekdayFmt.format(Date.parse(`${day.date}T00:00:00Z`)) }}</p>
        <p class="text-sm font-semibold">{{ formatDayMonth(day.date) }}</p>
      </div>
      <div class="space-y-1 p-1.5">
        <p v-if="isBusy(day)" class="flex items-center gap-1 text-[11px] font-medium text-orange-600"><Flame class="size-3" />{{ day.entries.length }} people off</p>
        <CalendarChip v-for="entry in day.entries" :key="entry.id" :entry="entry" @select="emit('select', $event)" />
        <p v-if="!day.entries.length" class="pt-2 text-center text-xs text-muted-foreground">—</p>
      </div>
    </div>
  </div>
</template>
