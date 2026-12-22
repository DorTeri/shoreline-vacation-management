<script setup lang="ts">
import { Flame } from '@lucide/vue'
import { computed } from 'vue'
import { buildMonthGrid, isBusy } from '@/composables/calendarGrid'
import { cn } from '@/lib/utils'
import type { CalendarEntry, IsoDate } from '@/types/api'
import CalendarChip from './CalendarChip.vue'

const props = defineProps<{ date: IsoDate; entries: CalendarEntry[] }>()
const emit = defineEmits<{ select: [CalendarEntry]; showWeek: [IsoDate] }>()

const MAX_VISIBLE = 3
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const weeks = computed(() => buildMonthGrid(props.date, props.entries))
</script>

<template>
  <div class="overflow-hidden rounded-lg border bg-background">
    <div class="grid grid-cols-7 border-b bg-muted/50 text-xs font-medium text-muted-foreground">
      <div v-for="d in WEEKDAYS" :key="d" class="px-2 py-2">{{ d }}</div>
    </div>
    <div v-for="(week, i) in weeks" :key="i" class="grid grid-cols-7 border-b last:border-b-0">
      <div
        v-for="day in week"
        :key="day.date"
        :class="cn('min-h-28 space-y-1 border-r p-1.5 last:border-r-0', !day.inMonth && 'bg-muted/40 text-muted-foreground', day.isWeekend && day.inMonth && 'bg-muted/20')"
        :aria-label="day.date"
      >
        <div class="flex items-center justify-between">
          <span
            :class="cn('flex size-6 items-center justify-center rounded-full text-xs', day.isToday && 'bg-primary font-semibold text-primary-foreground')"
            :aria-current="day.isToday ? 'date' : undefined"
          >
            {{ day.dayNumber }}
          </span>
          <span v-if="isBusy(day)" class="flex items-center gap-0.5 text-[10px] font-medium text-orange-600" :title="`${day.entries.length} people off`">
            <Flame class="size-3" />{{ day.entries.length }}
          </span>
        </div>
        <CalendarChip v-for="entry in day.entries.slice(0, MAX_VISIBLE)" :key="entry.id" :entry="entry" @select="emit('select', $event)" />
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
</template>
