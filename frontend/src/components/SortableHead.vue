<script setup lang="ts">
import { ArrowDown, ArrowUp, ChevronsUpDown } from '@lucide/vue'
import { computed } from 'vue'
import { TableHead } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { RequestSort, RequestSortField } from '@/types/api'

const props = defineProps<{ field: RequestSortField; label: string; current: RequestSort; class?: string }>()
defineEmits<{ sort: [RequestSortField] }>()

const active = computed(() => props.current.sort === props.field)
const ariaSort = computed(() =>
  active.value ? (props.current.order === 'asc' ? 'ascending' : 'descending') : undefined,
)
</script>

<template>
  <TableHead :class="props.class" :aria-sort="ariaSort">
    <button
      type="button"
      :class="
        cn(
          '-ml-2 inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-muted hover:text-foreground',
          active ? 'text-foreground' : 'text-muted-foreground',
        )
      "
      @click="$emit('sort', field)"
    >
      {{ label }}
      <ArrowUp v-if="active && current.order === 'asc'" class="size-3.5" aria-hidden="true" />
      <ArrowDown v-else-if="active" class="size-3.5" aria-hidden="true" />
      <ChevronsUpDown v-else class="size-3.5 opacity-50" aria-hidden="true" />
    </button>
  </TableHead>
</template>
