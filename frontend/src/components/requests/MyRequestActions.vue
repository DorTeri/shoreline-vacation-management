<script setup lang="ts">
import { Ban, Eye, Pencil } from '@lucide/vue'
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { today } from '@/lib/dates'
import { RequestStatus, type VacationRequest } from '@/types/api'

/** Row actions on "My requests": details, edit and cancel (the last two only while pending). */
const props = defineProps<{ request: VacationRequest }>()
defineEmits<{ details: []; edit: []; cancel: [] }>()

const isPending = computed(() => props.request.status === RequestStatus.PENDING)
// The server refuses to edit a request that has already started (START_IN_PAST); cancelling is still allowed.
const hasStarted = computed(() => props.request.startDate < today())
</script>

<template>
  <div class="flex justify-end gap-1">
    <Tooltip>
      <TooltipTrigger as-child
        ><Button size="icon-sm" variant="ghost" aria-label="Details and history" @click="$emit('details')"
          ><Eye /></Button
      ></TooltipTrigger>
      <TooltipContent>Details and history</TooltipContent>
    </Tooltip>
    <template v-if="isPending">
      <Tooltip v-if="hasStarted">
        <!-- A disabled button gets no pointer or focus events, so the wrapper carries the tooltip. -->
        <TooltipTrigger as-child>
          <span
            tabindex="0"
            class="inline-flex rounded-md"
            aria-label="Edit unavailable: this vacation has already started"
          >
            <Button size="icon-sm" variant="ghost" disabled aria-hidden="true" tabindex="-1"><Pencil /></Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>Already started: it can no longer be edited, only cancelled</TooltipContent>
      </Tooltip>
      <Tooltip v-else>
        <TooltipTrigger as-child
          ><Button size="icon-sm" variant="ghost" aria-label="Edit" @click="$emit('edit')"><Pencil /></Button
        ></TooltipTrigger>
        <TooltipContent>Edit</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger as-child
          ><Button
            size="icon-sm"
            variant="ghost"
            class="text-destructive"
            aria-label="Cancel request"
            @click="$emit('cancel')"
            ><Ban /></Button
        ></TooltipTrigger>
        <TooltipContent>Cancel request</TooltipContent>
      </Tooltip>
    </template>
  </div>
</template>
