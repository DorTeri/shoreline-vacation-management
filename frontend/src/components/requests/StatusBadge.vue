<script setup lang="ts">
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { RequestStatus } from '@/types/api'

defineProps<{ status: RequestStatus }>()
</script>

<template>
  <span
    :class="
      cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium',
        STATUS_META[status].badge,
      )
    "
  >
    <span :class="cn('size-1.5 rounded-full', STATUS_META[status].dot)" />
    {{ STATUS_META[status].label }}
  </span>
</template>
