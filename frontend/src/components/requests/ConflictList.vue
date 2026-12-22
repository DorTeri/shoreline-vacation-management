<script setup lang="ts">
import { TriangleAlert, Users } from '@lucide/vue'
import { watch } from 'vue'
import { requestsApi } from '@/api'
import { Button } from '@/components/ui/button'
import { useAsyncData } from '@/composables/useAsyncData'
import { formatRange } from '@/lib/dates'
import StatusBadge from './StatusBadge.vue'

/** Feature "team conflicts": who else is off during this request. */
const props = defineProps<{ requestId: string }>()
const { data: conflicts, error, reload } = useAsyncData(() => requestsApi.conflicts(props.requestId))

watch(
  () => props.requestId,
  () => {
    conflicts.value = null
    void reload()
  },
  { immediate: true },
)
</script>

<template>
  <div class="rounded-lg border p-3 text-sm">
    <div class="mb-2 flex items-center gap-2 font-medium">
      <TriangleAlert v-if="conflicts && conflicts.length" class="size-4 text-amber-500" />
      <Users v-else class="size-4 text-muted-foreground" />
      Team coverage
    </div>
    <div v-if="error" class="flex flex-wrap items-center justify-between gap-2 text-destructive" role="alert">
      <span>Could not check who else is off. {{ error.message }}</span>
      <Button size="xs" variant="outline" @click="reload">Retry</Button>
    </div>
    <p v-else-if="conflicts === null" class="text-muted-foreground">Checking…</p>
    <p v-else-if="conflicts.length === 0" class="text-muted-foreground">Nobody else is off during these dates.</p>
    <ul v-else class="space-y-1.5">
      <li v-for="c in conflicts" :key="c.id" class="flex items-center justify-between gap-2">
        <span
          ><strong>{{ c.user?.fullName }}</strong>
          <span class="text-muted-foreground">· {{ formatRange(c.startDate, c.endDate) }}</span></span
        >
        <StatusBadge :status="c.status" />
      </li>
    </ul>
  </div>
</template>
