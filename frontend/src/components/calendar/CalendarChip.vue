<script setup lang="ts">
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { CalendarEntry } from '@/types/api'

defineProps<{ entry: CalendarEntry }>()
defineEmits<{ select: [CalendarEntry] }>()
</script>

<template>
  <button
    type="button"
    :class="
      cn(
        'flex w-full items-center gap-1 truncate rounded px-1.5 py-0.5 text-left text-xs font-medium transition-colors',
        STATUS_META[entry.status].chip,
        entry.isMine && 'ring-2 ring-teal-500/50 ring-offset-1',
      )
    "
    :title="`${entry.userName} · ${STATUS_META[entry.status].label}`"
    @click.stop="$emit('select', entry)"
  >
    <span class="truncate">{{ entry.userName }}</span>
  </button>
</template>
