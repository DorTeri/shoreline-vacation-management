<script setup lang="ts">
import { computed } from 'vue'
import ConflictList from '@/components/requests/ConflictList.vue'
import ReviewActions from '@/components/requests/ReviewActions.vue'
import StatusBadge from '@/components/requests/StatusBadge.vue'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatLongDate } from '@/lib/dates'
import { plural } from '@/lib/plural'
import { useAuthStore } from '@/stores/auth'
import { RequestStatus, type CalendarEntry } from '@/types/api'

/** Vacation details from the calendar. Validators can decide on a pending request right here. */
const props = defineProps<{ entry: CalendarEntry | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ reviewed: [] }>()

const auth = useAuthStore()
const canReview = computed(() => auth.isValidator && props.entry?.status === RequestStatus.PENDING)

/** Decided here, or already decided elsewhere: close, and the calendar reloads with the real status. */
function onReviewed() {
  open.value = false
  emit('reviewed')
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent v-if="entry" class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ entry.userName }}{{ entry.isMine ? ' (you)' : '' }}</DialogTitle>
        <DialogDescription>Vacation details</DialogDescription>
      </DialogHeader>
      <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt class="text-muted-foreground">From</dt>
          <dd class="font-medium">{{ formatLongDate(entry.startDate) }}</dd>
        </div>
        <div>
          <dt class="text-muted-foreground">To</dt>
          <dd class="font-medium">{{ formatLongDate(entry.endDate) }}</dd>
        </div>
        <div>
          <dt class="text-muted-foreground">Number of days</dt>
          <dd class="font-medium">
            {{ plural(entry.days, 'day') }}
            <span class="font-normal text-muted-foreground">· {{ entry.workingDays ?? '–' }} working</span>
          </dd>
        </div>
        <div>
          <dt class="text-muted-foreground">Status</dt>
          <dd><StatusBadge :status="entry.status" /></dd>
        </div>
        <div v-if="entry.reason" class="col-span-2">
          <dt class="text-muted-foreground">Reason</dt>
          <dd>{{ entry.reason }}</dd>
        </div>
      </dl>
      <template v-if="canReview">
        <ConflictList :request-id="entry.id" />
        <ReviewActions
          :request-id="entry.id"
          :employee="entry.userName"
          @reviewed="onReviewed"
          @outdated="onReviewed"
        />
      </template>
      <p v-else-if="entry.status === RequestStatus.PENDING && !auth.isValidator" class="text-xs text-muted-foreground">
        Waiting for a validator's decision.
      </p>
    </DialogContent>
  </Dialog>
</template>
