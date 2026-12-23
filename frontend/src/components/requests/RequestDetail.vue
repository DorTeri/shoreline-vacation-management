<script setup lang="ts">
import { Landmark, X } from '@lucide/vue'
import { computed, watch } from 'vue'
import { requestsApi, statsApi } from '@/api'
import UsageBar from '@/components/common/UsageBar.vue'
import ErrorAlert from '@/components/ErrorAlert.vue'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAsyncData } from '@/composables/useAsyncData'
import { formatDateTime, formatLongDate } from '@/lib/dates'
import { plural, pluralDays } from '@/lib/plural'
import { STATUS_META } from '@/lib/status'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth'
import { RequestStatus, type HistoryAction, type VacationRequest, type VacationRequestDetail } from '@/types/api'
import ConflictList from './ConflictList.vue'
import ReviewActions from './ReviewActions.vue'
import StatusBadge from './StatusBadge.vue'

/**
 * Request details, the employee's balance (validators), who else is off, review actions and history.
 * Shown in a dialog, or (`variant="panel"`) beside the review table on wide screens.
 */
const props = withDefaults(
  defineProps<{ requestId: string | null; active?: boolean; variant?: 'dialog' | 'panel' }>(),
  { active: true, variant: 'dialog' },
)
const emit = defineEmits<{ changed: [VacationRequest]; loaded: [VacationRequestDetail]; close: [] }>()

const auth = useAuthStore()
const {
  data: detail,
  error,
  reload,
} = useAsyncData(() => (props.requestId ? requestsApi.get(props.requestId) : Promise.resolve(null)))

// The employee's allowance in the year the vacation starts (validators only; a hint, so errors hide it).
const balanceYear = computed(() => (detail.value ? Number(detail.value.startDate.slice(0, 4)) : null))
const { data: overview, reload: reloadBalance } = useAsyncData(() =>
  auth.isValidator && balanceYear.value ? statsApi.overview(balanceYear.value) : Promise.resolve(null),
)
const usage = computed(() => overview.value?.people.find((p) => p.userId === detail.value?.user?.id) ?? null)

const ACTION_LABEL: Record<HistoryAction, string> = {
  SUBMITTED: 'Submitted',
  UPDATED: 'Edited',
  CANCELLED: 'Cancelled',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}

// Fresh data every time it opens or the request changes; never show the previous request while the next one loads.
watch(
  [() => props.active, () => props.requestId],
  ([isActive, id]) => {
    if (!isActive || !id) return
    detail.value = null
    overview.value = null
    void reload()
  },
  { immediate: true },
)
watch(detail, (d) => {
  if (!d) return
  emit('loaded', d)
  void reloadBalance()
})

const canReview = computed(() => auth.isValidator && detail.value?.status === RequestStatus.PENDING)
const waitingDays = computed(() =>
  detail.value ? Math.max(Math.floor((Date.now() - Date.parse(detail.value.createdAt)) / 86_400_000), 0) : 0,
)

async function onReviewed(updated: VacationRequest) {
  emit('changed', updated)
  await reload()
}

/** Decided elsewhere meanwhile: show the real status here, and let the list refresh too. */
async function onOutdated() {
  await reload()
  if (detail.value) emit('changed', detail.value)
}
</script>

<template>
  <!-- grid-cols-1 (minmax(0, 1fr)): a long name or email truncates instead of widening the panel. -->
  <div class="grid grid-cols-1 gap-5">
    <div v-if="variant === 'panel'" class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p
          v-if="detail"
          :class="[
            'mb-1 text-xs font-semibold tracking-wide uppercase',
            detail.status === RequestStatus.PENDING ? 'text-amber-700' : 'text-muted-foreground',
          ]"
        >
          {{ STATUS_META[detail.status].label }}
          <template v-if="detail.status === RequestStatus.PENDING">
            · {{ waitingDays ? `waiting ${plural(waitingDays, 'day')}` : 'arrived today' }}</template
          >
        </p>
        <h2 class="truncate text-xl font-bold tracking-tight">{{ detail?.user?.fullName ?? 'Loading…' }}</h2>
        <p v-if="detail" class="truncate text-sm text-muted-foreground">{{ detail.user?.email }}</p>
      </div>
      <Button size="icon-sm" variant="ghost" aria-label="Close details" @click="emit('close')"><X /></Button>
    </div>

    <ErrorAlert v-if="error" :message="error.message" @retry="reload" />
    <div v-else-if="!detail" class="space-y-3"><Skeleton class="h-20 w-full" /><Skeleton class="h-32 w-full" /></div>

    <template v-else>
      <dl class="grid grid-cols-2 gap-2.5 text-sm">
        <div class="rounded-lg bg-muted/60 p-3">
          <dt class="text-xs text-muted-foreground">From</dt>
          <dd class="font-semibold">{{ formatLongDate(detail.startDate) }}</dd>
        </div>
        <div class="rounded-lg bg-muted/60 p-3">
          <dt class="text-xs text-muted-foreground">To</dt>
          <dd class="font-semibold">{{ formatLongDate(detail.endDate) }}</dd>
        </div>
        <div class="rounded-lg bg-muted/60 p-3">
          <dt class="text-xs text-muted-foreground">Vacation days</dt>
          <dd class="font-semibold">
            {{ pluralDays(detail.workingDays) }}
            <span v-if="detail.days !== detail.workingDays" class="block text-xs font-normal text-muted-foreground"
              >of {{ plural(detail.days, 'calendar day') }}</span
            >
          </dd>
        </div>
        <div class="rounded-lg bg-muted/60 p-3">
          <dt class="text-xs text-muted-foreground">Status</dt>
          <dd class="mt-0.5"><StatusBadge :status="detail.status" /></dd>
        </div>
        <div
          v-if="detail.holidays.length"
          class="col-span-2 rounded-lg bg-violet-50 p-3 text-violet-900"
          data-testid="detail-holidays"
        >
          <dt class="text-xs font-medium">Public holidays, not deducted</dt>
          <dd v-for="h in detail.holidays" :key="h.date" class="flex items-center gap-1.5">
            <Landmark class="size-3.5 shrink-0" aria-hidden="true" />{{ h.name }} · {{ formatLongDate(h.date) }}
          </dd>
        </div>
        <div v-if="detail.reason" class="col-span-2 rounded-lg bg-muted/60 p-3">
          <dt class="text-xs text-muted-foreground">Reason</dt>
          <dd>{{ detail.reason }}</dd>
        </div>
        <div v-if="detail.reviewComment" class="col-span-2 rounded-lg bg-teal-50 p-3">
          <dt class="text-xs font-medium text-teal-800">Comment from {{ detail.reviewer?.fullName }}</dt>
          <dd class="italic">“{{ detail.reviewComment }}”</dd>
        </div>
      </dl>

      <section v-if="usage" class="grid gap-2">
        <div class="flex items-baseline justify-between gap-2">
          <h3 class="text-sm font-semibold">Balance in {{ balanceYear }}</h3>
          <span class="text-sm text-muted-foreground tabular-nums"
            >{{ usage.remainingDays }} of {{ usage.allowance }} left</span
          >
        </div>
        <UsageBar :approved="usage.approvedDays" :pending="usage.pendingDays" :allowance="usage.allowance" size="md" />
        <p class="text-xs text-muted-foreground">
          {{ usage.approvedDays }} approved · {{ usage.pendingDays }} pending
          <template v-if="detail.status === RequestStatus.PENDING">(this request included)</template>
        </p>
      </section>

      <ConflictList v-if="auth.isValidator" :request-id="detail.id" />
      <ReviewActions
        v-if="canReview"
        :request-id="detail.id"
        :employee="detail.user?.fullName"
        @reviewed="onReviewed"
        @outdated="onOutdated"
      />

      <section>
        <h3 class="mb-2 text-sm font-semibold">History</h3>
        <ol class="relative ml-2 border-l pl-4">
          <li v-for="h in detail.history" :key="h.id" class="relative pb-3 last:pb-0">
            <span
              :class="
                cn(
                  'absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-4 ring-background',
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
    </template>
  </div>
</template>
