<script setup lang="ts">
import { computed } from 'vue'

/** Allowance as one bar: approved (teal), then pending (amber), then what is left (grey). */
const props = withDefaults(
  defineProps<{ approved: number; pending: number; allowance: number; size?: 'sm' | 'md' }>(),
  { size: 'sm' },
)
const pct = (n: number) => (props.allowance > 0 ? Math.min((n / props.allowance) * 100, 100) : 0)
const approvedPct = computed(() => pct(props.approved))
const pendingPct = computed(() => Math.min(pct(props.pending), 100 - approvedPct.value))
</script>

<template>
  <div
    :class="['flex overflow-hidden rounded-full bg-zinc-100', size === 'md' ? 'h-2.5' : 'h-1.5']"
    role="img"
    :aria-label="`${approved} approved and ${pending} pending of ${allowance} days`"
  >
    <span class="bg-teal-700 transition-[width] duration-500" :style="{ width: `${approvedPct}%` }" />
    <span class="bg-amber-500 transition-[width] duration-500" :style="{ width: `${pendingPct}%` }" />
  </div>
</template>
