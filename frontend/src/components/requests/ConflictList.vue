<script setup lang="ts">
import { TriangleAlert, Users } from '@lucide/vue'
import { ref, watch } from 'vue'
import { requestsApi } from '@/api'
import { formatRange } from '@/lib/dates'
import type { Conflict } from '@/types/api'
import StatusBadge from './StatusBadge.vue'

/** Feature "team conflicts": who else is off during this request. */
const props = defineProps<{ requestId: string }>()
const conflicts = ref<Conflict[] | null>(null)

watch(
  () => props.requestId,
  async (id) => {
    conflicts.value = null
    conflicts.value = await requestsApi.conflicts(id).catch(() => [])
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
    <p v-if="conflicts === null" class="text-muted-foreground">Checking…</p>
    <p v-else-if="conflicts.length === 0" class="text-muted-foreground">Nobody else is off during these dates.</p>
    <ul v-else class="space-y-1.5">
      <li v-for="c in conflicts" :key="c.id" class="flex items-center justify-between gap-2">
        <span><strong>{{ c.user?.fullName }}</strong> <span class="text-muted-foreground">· {{ formatRange(c.startDate, c.endDate) }}</span></span>
        <StatusBadge :status="c.status" />
      </li>
    </ul>
  </div>
</template>
