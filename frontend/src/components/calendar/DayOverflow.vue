<script setup lang="ts">
import { Landmark } from '@lucide/vue'
import { ref } from 'vue'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatLongDate } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { CalendarEntry, IsoDate } from '@/types/api'
import CalendarChip from './CalendarChip.vue'

/** "+N more" on a busy month day: opens the whole list of that day, so the cell never has to grow. */
const props = defineProps<{
  date: IsoDate
  entries: CalendarEntry[]
  hidden: number
  holiday?: string
  /** Only the day number fits: a small "+N" next to it instead of a full row. */
  compact?: boolean
}>()
const emit = defineEmits<{ select: [CalendarEntry]; showWeek: [IsoDate] }>()

const open = ref(false)

function select(entry: CalendarEntry) {
  open.value = false
  emit('select', entry)
}
function showWeek() {
  open.value = false
  emit('showWeek', props.date)
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <button
        type="button"
        :class="
          cn(
            'rounded text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            compact ? 'px-1 leading-5' : 'block h-5 w-full px-1.5 text-left',
          )
        "
        :aria-label="`${formatLongDate(date)}: ${entries.length} people off, show all`"
        data-testid="day-more"
      >
        +{{ hidden }}<template v-if="!compact"> more</template>
      </button>
    </PopoverTrigger>
    <PopoverContent align="start" class="w-64 p-3">
      <p class="text-sm font-semibold">{{ formatLongDate(date) }}</p>
      <p v-if="holiday" class="mt-1 flex items-center gap-1.5 text-xs font-medium text-violet-800">
        <Landmark class="size-3.5 shrink-0" aria-hidden="true" />Public holiday: {{ holiday }}
      </p>
      <p class="mt-1 text-xs text-muted-foreground">{{ entries.length }} people off</p>
      <div class="mt-2 max-h-60 space-y-1 overflow-y-auto pr-0.5">
        <CalendarChip v-for="entry in entries" :key="entry.id" :entry="entry" @select="select" />
      </div>
      <button type="button" class="mt-3 text-xs font-medium text-teal-700 hover:underline" @click="showWeek">
        Open this week
      </button>
    </PopoverContent>
  </Popover>
</template>
