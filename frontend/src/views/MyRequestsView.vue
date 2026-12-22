<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { requestsApi, usersApi } from '@/api'
import { toApiError } from '@/api/http'
import ErrorAlert from '@/components/ErrorAlert.vue'
import SortableHead from '@/components/SortableHead.vue'
import BalanceCard from '@/components/requests/BalanceCard.vue'
import MyRequestActions from '@/components/requests/MyRequestActions.vue'
import RequestDetailDialog from '@/components/requests/RequestDetailDialog.vue'
import RequestFormDialog from '@/components/requests/RequestFormDialog.vue'
import StatusBadge from '@/components/requests/StatusBadge.vue'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAsyncData } from '@/composables/useAsyncData'
import { useDeepLinkDialog } from '@/composables/useDeepLinkDialog'
import { formatRange, formatTimestampDate, today } from '@/lib/dates'
import { plural } from '@/lib/plural'
import { DEFAULT_SORT, nextSort, sortRequests } from '@/lib/sorting'
import { ALL, STATUS_META, STATUSES, type StatusFilter } from '@/lib/status'
import { useNotificationsStore } from '@/stores/notifications'
import { RequestStatus, type RequestSort, type RequestSortField, type VacationRequest } from '@/types/api'

const tab = ref<StatusFilter>(ALL)
const currentYear = Number(today().slice(0, 4))
const balanceYears = [currentYear, currentYear + 1]
const balanceYear = ref(currentYear)

const formOpen = ref(false)
const editing = ref<VacationRequest | null>(null)
const { isOpen: detailOpen, id: detailId, show: openDetail } = useDeepLinkDialog()

const { data: requests, error: requestsError, reload: loadRequests } = useAsyncData(() => requestsApi.mine())
const {
  data: balance,
  error: balanceError,
  reload: loadBalance,
} = useAsyncData(() => usersApi.myBalance(balanceYear.value))
watch(
  balanceYear,
  () => {
    balance.value = null // never show last year's numbers under this year's label
    void loadBalance()
  },
  { immediate: true },
)
void loadRequests()

/** After a change: the list and the balance both move. */
const load = () => Promise.all([loadRequests(), loadBalance()])
// A decision on one of my requests arrives as a notification: refresh the list and the balance with it.
const notifications = useNotificationsStore()
watch(() => notifications.arrivals, load)

const counts = computed(() => {
  const list = requests.value ?? []
  const c: Record<StatusFilter, number> = { ALL: list.length, PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 }
  for (const r of list) c[r.status]++
  return c
})
// The whole list is already here (no paging), so sorting happens in the browser, with the server's rules.
const sort = ref<RequestSort>(DEFAULT_SORT)
const sortBy = (field: RequestSortField) => (sort.value = nextSort(sort.value, field))
const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'createdAt:desc', label: 'Newest submitted' },
  { value: 'startDate:asc', label: 'Dates, soonest first' },
  { value: 'startDate:desc', label: 'Dates, latest first' },
  { value: 'status:asc', label: 'Status, pending first' },
]
const sortOption = computed<string>({
  get: () => `${sort.value.sort}:${sort.value.order}`,
  set: (v) => {
    const [field, order] = v.split(':') as [RequestSortField, 'asc' | 'desc']
    sort.value = { sort: field, order }
  },
})
const visible = computed(() =>
  sortRequests(
    (tab.value === ALL ? requests.value : requests.value?.filter((r) => r.status === tab.value)) ?? [],
    sort.value,
  ),
)

function openCreate() {
  editing.value = null
  formOpen.value = true
}
function openEdit(r: VacationRequest) {
  editing.value = r
  formOpen.value = true
}

// Cancelling asks for confirmation first. Focus goes back to the button that opened the dialog when it still exists.
const cancelTarget = ref<VacationRequest | null>(null)
const cancelling = ref(false)
let returnFocusTo: HTMLElement | null = null

function askCancel(r: VacationRequest) {
  returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null
  cancelTarget.value = r
}

function onCancelDialogOpen(isOpen: boolean) {
  if (!isOpen && !cancelling.value) cancelTarget.value = null
}

function restoreFocus(event: Event) {
  if (returnFocusTo?.isConnected) {
    event.preventDefault()
    returnFocusTo.focus()
  }
}

async function confirmCancel() {
  if (!cancelTarget.value) return
  cancelling.value = true
  try {
    await requestsApi.cancel(cancelTarget.value.id)
    toast.success('Request cancelled')
    cancelTarget.value = null
    await load()
  } catch (e) {
    toast.error(toApiError(e).message)
  } finally {
    cancelling.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">My requests</h1>
        <p class="text-sm text-muted-foreground">Submit time off and follow its status.</p>
      </div>
      <Button @click="openCreate"><Plus /> New request</Button>
    </div>

    <div class="grid gap-4 md:grid-cols-3">
      <BalanceCard
        v-model:year="balanceYear"
        :balance="balance"
        :years="balanceYears"
        :error="balanceError?.message"
        @retry="loadBalance"
      />
      <Card class="flex flex-col justify-center gap-1 p-6 md:col-span-2">
        <p class="text-sm text-muted-foreground">Status overview</p>
        <div class="flex flex-wrap gap-6">
          <div v-for="s in STATUSES" :key="s">
            <p class="text-2xl font-semibold tabular-nums">{{ counts[s] }}</p>
            <p class="text-xs text-muted-foreground">{{ STATUS_META[s].label }}</p>
          </div>
        </div>
      </Card>
    </div>

    <Card class="gap-0 p-0">
      <div class="overflow-x-auto border-b p-3">
        <Tabs v-model="tab">
          <TabsList>
            <TabsTrigger :value="ALL">All ({{ counts.ALL }})</TabsTrigger>
            <TabsTrigger v-for="s in STATUSES" :key="s" :value="s"
              >{{ STATUS_META[s].label }} ({{ counts[s] }})</TabsTrigger
            >
          </TabsList>
        </Tabs>
      </div>

      <div v-if="requestsError" class="p-4"><ErrorAlert :message="requestsError.message" @retry="loadRequests" /></div>
      <div v-else-if="requests === null" class="space-y-3 p-4">
        <Skeleton v-for="i in 3" :key="i" class="h-6 w-full" />
      </div>
      <p v-else-if="visible.length === 0" class="py-10 text-center text-sm text-muted-foreground">
        No requests here yet.
        <button class="text-primary hover:underline" @click="openCreate">Plan some time off</button>.
      </p>
      <template v-else>
        <div class="border-b p-3 md:hidden">
          <Select v-model="sortOption">
            <SelectTrigger class="w-full" aria-label="Sort by"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="o in SORT_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <!-- Phones: one card per request, actions always visible (no horizontal scrolling). -->
        <ul class="divide-y md:hidden">
          <li v-for="r in visible" :key="r.id" class="flex items-start justify-between gap-3 p-4">
            <div class="min-w-0 space-y-1 text-sm">
              <p class="font-medium">{{ formatRange(r.startDate, r.endDate) }}</p>
              <p class="text-muted-foreground">
                {{ plural(r.workingDays, 'working day') }} · submitted {{ formatTimestampDate(r.createdAt) }}
              </p>
              <p v-if="r.reason" class="truncate text-muted-foreground">{{ r.reason }}</p>
              <StatusBadge :status="r.status" />
              <p v-if="r.status === RequestStatus.REJECTED && r.reviewComment" class="text-xs text-muted-foreground">
                “{{ r.reviewComment }}”
              </p>
            </div>
            <MyRequestActions :request="r" @details="openDetail(r.id)" @edit="openEdit(r)" @cancel="askCancel(r)" />
          </li>
        </ul>

        <Table class="hidden md:table">
          <TableHeader>
            <TableRow>
              <SortableHead class="pl-4" field="startDate" label="Dates" :current="sort" @sort="sortBy" />
              <TableHead>Working days</TableHead>
              <TableHead>Reason</TableHead>
              <SortableHead field="status" label="Status" :current="sort" @sort="sortBy" />
              <SortableHead field="createdAt" label="Submitted" :current="sort" @sort="sortBy" />
              <TableHead class="pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="r in visible" :key="r.id">
              <TableCell class="pl-4 font-medium">{{ formatRange(r.startDate, r.endDate) }}</TableCell>
              <TableCell class="tabular-nums">{{ r.workingDays }}</TableCell>
              <TableCell class="max-w-56 truncate text-muted-foreground">{{ r.reason ?? '—' }}</TableCell>
              <TableCell>
                <StatusBadge :status="r.status" />
                <p
                  v-if="r.status === RequestStatus.REJECTED && r.reviewComment"
                  class="mt-1 max-w-56 truncate text-xs text-muted-foreground"
                  :title="r.reviewComment"
                >
                  “{{ r.reviewComment }}”
                </p>
              </TableCell>
              <TableCell class="text-muted-foreground">{{ formatTimestampDate(r.createdAt) }}</TableCell>
              <TableCell class="pr-4 text-right">
                <MyRequestActions :request="r" @details="openDetail(r.id)" @edit="openEdit(r)" @cancel="askCancel(r)" />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </template>
    </Card>

    <RequestFormDialog v-model:open="formOpen" :request="editing" @saved="load" />
    <RequestDetailDialog v-model:open="detailOpen" :request-id="detailId" />

    <AlertDialog :open="cancelTarget !== null" @update:open="onCancelDialogOpen">
      <AlertDialogContent @close-auto-focus="restoreFocus">
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this request?</AlertDialogTitle>
          <AlertDialogDescription v-if="cancelTarget">
            Your vacation {{ formatRange(cancelTarget.startDate, cancelTarget.endDate) }} will be withdrawn. This cannot
            be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="cancelling">Keep it</AlertDialogCancel>
          <Button variant="destructive" :disabled="cancelling" @click="confirmCancel">{{
            cancelling ? 'Cancelling…' : 'Cancel request'
          }}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
