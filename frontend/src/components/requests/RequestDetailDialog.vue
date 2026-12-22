<script setup lang="ts">
import { computed, watch } from 'vue'
import { requestsApi } from '@/api'
import ErrorAlert from '@/components/ErrorAlert.vue'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useAsyncData } from '@/composables/useAsyncData'
import { formatDateTime, formatLongDate } from '@/lib/dates'
import { plural } from '@/lib/plural'
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth'
import { RequestStatus, type HistoryAction, type VacationRequest } from '@/types/api'
import ConflictList from './ConflictList.vue'
import ReviewActions from './ReviewActions.vue'
import StatusBadge from './StatusBadge.vue'

/** Request details + history timeline; validators can review a pending request from here. */
const props = defineProps<{ requestId: string | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ changed: [VacationRequest] }>()

const auth = useAuthStore()
const {
  data: detail,
  error,
  reload,
} = useAsyncData(() => (props.requestId ? requestsApi.get(props.requestId) : Promise.resolve(null)))

const ACTION_LABEL: Record<HistoryAction, string> = {
  SUBMITTED: 'Submitted',
  UPDATED: 'Edited',
  CANCELLED: 'Cancelled',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}

// Fresh data every time the dialog opens; never show the previous request while the next one loads.
watch(
  [open, () => props.requestId],
  ([isOpen, id]) => {
    if (!isOpen || !id) return
    detail.value = null
    void reload()
  },
  { immediate: true },
)

const canReview = computed(() => auth.isValidator && detail.value?.status === RequestStatus.PENDING)

async function onReviewed(updated: VacationRequest) {
  emit('changed', updated)
  await reload()
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Vacation request</DialogTitle>
        <DialogDescription>{{
          detail ? `${detail.user?.fullName} · ${detail.user?.email}` : 'Loading…'
        }}</DialogDescription>
      </DialogHeader>

      <ErrorAlert v-if="error" :message="error.message" @retry="reload" />
      <div v-else-if="!detail" class="space-y-3"><Skeleton class="h-20 w-full" /><Skeleton class="h-32 w-full" /></div>

      <div v-else class="grid gap-4">
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt class="text-muted-foreground">From</dt>
            <dd class="font-medium">{{ formatLongDate(detail.startDate) }}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">To</dt>
            <dd class="font-medium">{{ formatLongDate(detail.endDate) }}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Duration</dt>
            <dd class="font-medium">
              {{ plural(detail.workingDays, 'working day') }}
              <span class="font-normal text-muted-foreground">· {{ plural(detail.days, 'calendar day') }}</span>
            </dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Status</dt>
            <dd><StatusBadge :status="detail.status" /></dd>
          </div>
          <div v-if="detail.reason" class="col-span-2">
            <dt class="text-muted-foreground">Reason</dt>
            <dd>{{ detail.reason }}</dd>
          </div>
          <div v-if="detail.reviewComment" class="col-span-2">
            <dt class="text-muted-foreground">Comment from {{ detail.reviewer?.fullName }}</dt>
            <dd class="italic">“{{ detail.reviewComment }}”</dd>
          </div>
        </dl>

        <ConflictList v-if="auth.isValidator" :request-id="detail.id" />
        <ReviewActions
          v-if="canReview"
          :request-id="detail.id"
          :employee="detail.user?.fullName"
          @reviewed="onReviewed"
        />

        <section>
          <h3 class="mb-2 text-sm font-medium">History</h3>
          <ol class="relative ml-2 border-l pl-4">
            <li v-for="h in detail.history" :key="h.id" class="relative pb-3 last:pb-0">
              <span
                :class="
                  cn(
                    'absolute -left-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-background',
                    STATUS_META[h.toStatus].dot,
                  )
                "
              />
              <p class="text-sm">
                <strong>{{ ACTION_LABEL[h.action] }}</strong> by {{ h.actor?.fullName ?? 'someone' }}
              </p>
              <p class="text-xs text-muted-foreground">{{ formatDateTime(h.createdAt) }}</p>
              <p v-if="h.comment" class="mt-0.5 text-sm text-muted-foreground">{{ h.comment }}</p>
            </li>
          </ol>
        </section>
      </div>
    </DialogContent>
  </Dialog>
</template>
