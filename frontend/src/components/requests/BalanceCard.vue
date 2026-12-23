<script setup lang="ts">
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { Balance } from '@/types/api'

/** The year's allowance as a ring: approved (teal), pending (amber), the rest left. */
const props = defineProps<{ balance: Balance | null; years: number[]; error?: string }>()
defineEmits<{ retry: [] }>()
const year = defineModel<number>('year', { required: true })

const R = 42
const CIRCUMFERENCE = 2 * Math.PI * R
const share = (n: number) =>
  props.balance && props.balance.allowance > 0 ? Math.min(n / props.balance.allowance, 1) * CIRCUMFERENCE : 0
const approvedLength = computed(() => share(props.balance?.approvedDays ?? 0))
const pendingLength = computed(() =>
  Math.min(share(props.balance?.pendingDays ?? 0), CIRCUMFERENCE - approvedLength.value),
)
</script>

<template>
  <!-- A size container: in a very narrow card the legend goes under the ring instead of being cut off. -->
  <div class="@container flex flex-col rounded-xl border bg-card p-5">
    <div class="flex items-center justify-between">
      <h2 class="text-sm font-semibold">Vacation balance</h2>
      <div class="flex rounded-lg bg-muted p-0.5 text-xs" role="group" aria-label="Balance year">
        <button
          v-for="y in years"
          :key="y"
          type="button"
          :class="[
            'rounded-md px-2.5 py-1',
            y === year ? 'bg-background font-semibold shadow-sm' : 'text-muted-foreground',
          ]"
          :aria-pressed="y === year"
          @click="year = y"
        >
          {{ y }}
        </button>
      </div>
    </div>

    <div v-if="error" class="mt-4">
      <p class="text-sm text-destructive" role="alert">Could not load your balance. {{ error }}</p>
      <Button size="xs" variant="outline" class="mt-2" @click="$emit('retry')">Retry</Button>
    </div>
    <!-- Same height loaded or not: switching the year must not push the page around. -->
    <div
      v-else
      class="mt-4 flex flex-col items-start gap-4 @[15rem]:flex-row @[15rem]:items-center @[15rem]:gap-5"
      :aria-busy="!balance"
    >
      <div class="relative size-28 shrink-0">
        <svg viewBox="0 0 100 100" class="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" :r="R" fill="none" stroke="var(--color-zinc-100)" stroke-width="10" />
          <circle
            cx="50"
            cy="50"
            :r="R"
            fill="none"
            stroke="var(--color-teal-700)"
            stroke-width="10"
            stroke-linecap="butt"
            :stroke-dasharray="`${approvedLength} ${CIRCUMFERENCE}`"
            class="transition-[stroke-dasharray] duration-700"
          />
          <circle
            cx="50"
            cy="50"
            :r="R"
            fill="none"
            stroke="var(--color-amber-500)"
            stroke-width="10"
            :stroke-dasharray="`${pendingLength} ${CIRCUMFERENCE}`"
            :stroke-dashoffset="-approvedLength"
            class="transition-[stroke-dasharray,stroke-dashoffset] duration-700"
          />
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center">
          <template v-if="balance">
            <span class="text-3xl leading-none font-bold tabular-nums">{{ balance.remainingDays }}</span>
            <span class="mt-1 text-[11px] text-muted-foreground">days left</span>
          </template>
          <Skeleton v-else class="h-8 w-10" />
        </div>
      </div>
      <dl class="grid w-full min-w-0 flex-1 gap-2 text-sm">
        <template v-if="balance">
          <div class="flex items-center justify-between gap-2">
            <dt class="flex items-center gap-2 text-muted-foreground">
              <span class="size-2.5 rounded-sm bg-teal-700" />Approved
            </dt>
            <dd class="font-semibold tabular-nums">{{ balance.approvedDays }}</dd>
          </div>
          <div class="flex items-center justify-between gap-2">
            <dt class="flex items-center gap-2 text-muted-foreground">
              <span class="size-2.5 rounded-sm bg-amber-500" />Pending
            </dt>
            <dd class="font-semibold tabular-nums">{{ balance.pendingDays }}</dd>
          </div>
          <div class="flex items-center justify-between gap-2 border-t pt-2">
            <dt class="text-muted-foreground">Allowance</dt>
            <dd class="font-semibold tabular-nums">{{ balance.allowance }}</dd>
          </div>
        </template>
        <template v-else>
          <Skeleton v-for="i in 3" :key="i" class="h-5 w-full" />
        </template>
      </dl>
    </div>
  </div>
</template>
