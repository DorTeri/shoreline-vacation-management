<script setup lang="ts">
import { computed } from 'vue'
import { buildTimeline } from '@/lib/calendar'
import { formatDayMonth, formatLongDate, formatWeekday } from '@/lib/dates'
import { pluralDays } from '@/lib/plural'
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { CalendarEntry, IsoDate, PublicHoliday } from '@/types/api'

/** The month as a timeline: one row per person who is off, a bar for each vacation. */
const props = defineProps<{ date: IsoDate; entries: CalendarEntry[]; holidays?: PublicHoliday[] }>()
const emit = defineEmits<{ select: [CalendarEntry] }>()

const timeline = computed(() => buildTimeline(props.date, props.entries))
const holidayOn = computed(() => new Map((props.holidays ?? []).map((h) => [h.date, h.name])))
const columns = computed(() => ({ gridTemplateColumns: `repeat(${timeline.value.days.length}, minmax(18px, 1fr))` }))
// The month fits the content area of a 1024px-wide laptop without sideways scrolling; narrower screens scroll it
// sideways inside the card, with the names pinned on the left.
const minWidth = computed(() => ({ minWidth: `calc(var(--name-w) + ${timeline.value.days.length * 18}px)` }))
</script>

<template>
  <!-- Desktop: the card takes the height the page gives it and scrolls inside, under a header that stays put. -->
  <div class="overflow-auto rounded-xl border bg-card [--name-w:7rem] sm:[--name-w:8.5rem]">
    <div :style="minWidth">
      <div class="sticky top-0 z-20 flex border-b bg-zinc-50">
        <div
          class="sticky left-0 z-10 flex w-(--name-w) shrink-0 items-center border-r bg-zinc-50 px-3 py-2 text-xs font-medium text-muted-foreground sm:px-4"
        >
          Person
        </div>
        <div class="grid flex-1" :style="columns">
          <div
            v-for="day in timeline.days"
            :key="day.date"
            :class="
              cn(
                'py-1.5 text-center text-[10px] leading-tight',
                day.isWeekend ? 'text-zinc-400' : 'text-muted-foreground',
                day.isToday && 'font-semibold text-teal-700',
                holidayOn.has(day.date) && 'bg-violet-100/80 font-medium text-violet-800',
              )
            "
            :title="holidayOn.has(day.date) ? `Public holiday: ${holidayOn.get(day.date)}` : undefined"
            :aria-current="day.isToday ? 'date' : undefined"
          >
            {{ formatWeekday(day.date).slice(0, 2) }}<br />
            <span :class="cn('text-xs', day.isToday && 'rounded-full bg-teal-700 px-1.5 text-white')">{{
              day.dayNumber
            }}</span>
          </div>
        </div>
      </div>

      <p v-if="!timeline.rows.length" class="px-4 py-10 text-center text-sm text-muted-foreground">
        Nobody is off this month.
      </p>
      <div v-for="row in timeline.rows" :key="row.userId" class="flex border-b last:border-b-0">
        <div
          class="sticky left-0 z-10 flex w-(--name-w) shrink-0 items-center gap-2 border-r bg-card px-3 py-2 sm:px-4"
        >
          <span class="truncate text-sm font-medium" :title="row.userName">{{ row.userName }}</span>
          <span v-if="row.isMine" class="rounded-full bg-teal-50 px-1.5 text-[10px] font-semibold text-teal-800"
            >You</span
          >
        </div>
        <div class="grid flex-1 py-1.5" :style="columns">
          <span
            v-for="(day, i) in timeline.days"
            :key="day.date"
            :class="cn('row-start-1 h-8', day.isWeekend && 'bg-zinc-50', day.isToday && 'bg-teal-50')"
            :style="{ gridColumn: i + 1 }"
          />
          <button
            v-for="bar in row.bars"
            :key="bar.entry.id"
            type="button"
            :class="
              cn(
                'row-start-1 mx-0.5 flex h-8 min-w-0 items-center truncate rounded-md px-1.5 text-left text-xs font-semibold transition hover:brightness-95',
                STATUS_META[bar.entry.status].bar,
                bar.continuesBefore && 'ml-0 rounded-l-none',
                bar.continuesAfter && 'mr-0 rounded-r-none',
                row.isMine && 'ring-2 ring-teal-500/40 ring-offset-1',
              )
            "
            :style="{ gridColumn: `${bar.start} / span ${bar.span}` }"
            :title="`${formatDayMonth(bar.entry.startDate)} – ${formatDayMonth(bar.entry.endDate)} · ${STATUS_META[bar.entry.status].label}`"
            :aria-label="`${row.userName}: ${formatLongDate(bar.entry.startDate)} to ${formatLongDate(bar.entry.endDate)}, ${STATUS_META[bar.entry.status].label}`"
            @click="emit('select', bar.entry)"
          >
            <span v-if="bar.span > 1" class="truncate">{{ pluralDays(bar.entry.workingDays) }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
