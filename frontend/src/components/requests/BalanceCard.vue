<script setup lang="ts">
import { computed } from 'vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { Balance } from '@/types/api'

const props = defineProps<{ balance: Balance | null }>()

const pct = (n: number) => (props.balance && props.balance.allowance > 0 ? (n / props.balance.allowance) * 100 : 0)
const approvedPct = computed(() => pct(props.balance?.approvedDays ?? 0))
const pendingPct = computed(() => pct(props.balance?.pendingDays ?? 0))
</script>

<template>
  <Card>
    <CardHeader>
      <CardDescription>Leave balance {{ balance?.year }}</CardDescription>
      <CardTitle class="text-3xl tabular-nums">
        <template v-if="balance">
          {{ balance.remainingDays }}
          <span class="text-base font-normal text-muted-foreground">/ {{ balance.allowance }} working days left</span>
        </template>
        <Skeleton v-else class="h-9 w-40" />
      </CardTitle>
    </CardHeader>
    <CardContent v-if="balance" class="space-y-2">
      <div class="flex h-2 overflow-hidden rounded-full bg-muted" role="img" :aria-label="`${balance.approvedDays} approved, ${balance.pendingDays} pending`">
        <div class="bg-emerald-600" :style="{ width: `${approvedPct}%` }" />
        <div class="bg-amber-400" :style="{ width: `${pendingPct}%` }" />
      </div>
      <div class="flex gap-4 text-xs text-muted-foreground">
        <span class="flex items-center gap-1.5"><span class="size-2 rounded-full bg-emerald-600" />{{ balance.approvedDays }} approved</span>
        <span class="flex items-center gap-1.5"><span class="size-2 rounded-full bg-amber-400" />{{ balance.pendingDays }} pending</span>
      </div>
    </CardContent>
  </Card>
</template>
