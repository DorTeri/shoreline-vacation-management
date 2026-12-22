<script setup lang="ts">
import { Skeleton } from '@/components/ui/skeleton'

/** One headline number. `tone` colours the note under it. */
defineProps<{
  label: string
  value: string | number | null
  note?: string
  tone?: 'default' | 'warning' | 'good' | 'danger'
}>()

const NOTE_CLASS = {
  default: 'text-muted-foreground',
  warning: 'text-amber-700',
  good: 'text-teal-700',
  danger: 'text-rose-700',
}
</script>

<template>
  <div class="rounded-xl border bg-card p-4 sm:p-5">
    <p class="text-[13px] font-medium text-muted-foreground">{{ label }}</p>
    <p v-if="value !== null" class="mt-1 text-3xl font-bold tracking-tight tabular-nums">{{ value }}</p>
    <Skeleton v-else class="mt-2 h-8 w-16" />
    <p v-if="note" :class="['mt-1 line-clamp-2 text-[13px]', NOTE_CLASS[tone ?? 'default']]" :title="note">
      {{ note }}
    </p>
  </div>
</template>
