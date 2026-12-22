<script setup lang="ts">
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { Balance } from '@/types/api'

const props = defineProps<{ balance: Balance | null; years: number[]; error?: string }>()
defineEmits<{ retry: [] }>()
const year = defineModel<number>('year', { required: true })

const pct = (n: number) => (props.balance && props.balance.allowance > 0 ? (n / props.balance.allowance) * 100 : 0)
const approvedPct = computed(() => pct(props.balance?.approvedDays ?? 0))
const pendingPct = computed(() => pct(props.balance?.pendingDays ?? 0))
</script>

<template>
  <Card>
    <CardHeader>
      <div class="flex items-center justify-between">
        <CardDescription>Vacation balance</CardDescription>
        <div class="flex rounded-md bg-muted p-0.5 text-xs" role="group" aria-label="Balance year">
          <button
            v-for="y in years"
            :key="y"
            type="button"
            :class="[
              'rounded px-2 py-0.5',
              y === year ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground',
            ]"
            :aria-pressed="y === year"
            @click="year = y"
          >
            {{ y }}
          </button>
        </div>
      </div>
      <CardTitle class="flex min-h-9 flex-wrap items-baseline gap-x-2 text-3xl tabular-nums">
        <template v-if="balance">
          {{ balance.remainingDays }}
          <span class="text-base font-normal text-muted-foreground">of {{ balance.allowance }} vacation days left</span>
        </template>
        <Skeleton v-else-if="!error" class="h-8 w-48" />
      </CardTitle>
    </CardHeader>
    <CardContent v-if="error">
      <p class="text-sm text-destructive" role="alert">Could not load your balance. {{ error }}</p>
      <Button size="xs" variant="outline" class="mt-2" @click="$emit('retry')">Retry</Button>
    </CardContent>
    <!-- Same height loaded or not: switching the year must not push the page around. -->
    <CardContent v-else class="space-y-2" :aria-busy="!balance">
      <template v-if="balance">
        <div
          class="flex h-2 overflow-hidden rounded-full bg-muted"
          role="img"
          :aria-label="`${balance.approvedDays} approved, ${balance.pendingDays} pending`"
        >
          <div class="bg-emerald-600" :style="{ width: `${approvedPct}%` }" />
          <div class="bg-amber-400" :style="{ width: `${pendingPct}%` }" />
        </div>
        <div class="flex h-4 gap-4 text-xs text-muted-foreground">
          <span class="flex items-center gap-1.5"
            ><span class="size-2 rounded-full bg-emerald-600" />{{ balance.approvedDays }} approved</span
          >
          <span class="flex items-center gap-1.5"
            ><span class="size-2 rounded-full bg-amber-400" />{{ balance.pendingDays }} pending</span
          >
        </div>
      </template>
      <template v-else>
        <Skeleton class="h-2 w-full rounded-full" />
        <Skeleton class="h-4 w-40" />
      </template>
    </CardContent>
  </Card>
</template>
