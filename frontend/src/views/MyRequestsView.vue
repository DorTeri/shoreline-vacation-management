<script setup lang="ts">
import { CalendarClock, Plus } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { requestsApi, usersApi } from '@/api'
import { toApiError } from '@/api/http'
import PageHeader from '@/components/common/PageHeader.vue'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAsyncData } from '@/composables/useAsyncData'
import { useDeepLinkDialog } from '@/composables/useDeepLinkDialog'
import { daysBetween, nextTimeOff } from '@/lib/analytics'
import { formatLongDate, formatRange, formatTimestampDate, today } from '@/lib/dates'
import { pluralDays } from '@/lib/plural'
import { DEFAULT_SORT, nextSort, sortRequests } from '@/lib/sorting'
import { ALL, STATUS_META, STATUSES, type StatusFilter } from '@/lib/status'
import { useNotificationsStore } from '@/stores/notifications'
import { useSummaryStore } from '@/stores/summary'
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

/** After a change: the list, the balance and the sidebar's balance all move. */
const summary = useSummaryStore()
const load = () => Promise.all([loadRequests(), loadBalance(), summary.refresh()])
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

// ---------- Next time off and days per month ----------
const todayDate = today()
const upcoming = computed(() => (requests.value ? nextTimeOff(requests.value, todayDate) : null))
const countdown = computed(() => {
  if (!upcoming.value) return null
  const days = daysBetween(todayDate, upcoming.value.startDate)
  return days <= 0 ? 'Enjoy it: you are off now' : days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`
})
const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
// From the server, like the balance: weekends and public holidays are already left out.
const months = computed(() => balance.value?.months ?? [])
const monthMax = computed(() => Math.max(...months.value.map((m) => m.approvedDays + m.pendingDays), 1))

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
  <!--
    Desktop: fills the content area (RouteMeta.fill): the summary keeps its size and the request list scrolls under
    its header. A size container: the summary follows the room the content column really has (the sidebar takes
    248px from lg), not the window width. Phones: extra room at the bottom so the floating "New request" button
    never covers the last request.
  -->
  <div class="@container flex flex-col gap-6 pb-20 sm:pb-0 lg:min-h-0 lg:flex-1 lg:short:gap-4">
    <PageHeader title="My requests" description="Plan time off and follow where each request stands.">
      <Button class="hidden sm:inline-flex" @click="openCreate"><Plus /> New request</Button>
    </PageHeader>

    <!--
      Two cards per row while three would squeeze the balance figures; the month chart then becomes a low strip
      across the row, so the request list keeps its room.
    -->
    <div class="grid shrink-0 gap-4 @2xl:grid-cols-2 @4xl:grid-cols-3">
      <BalanceCard
        v-model:year="balanceYear"
        class="lg:short:p-4"
        :balance="balance"
        :years="balanceYears"
        :error="balanceError?.message"
        @retry="loadBalance"
      />
      <section class="flex flex-col rounded-xl border bg-card p-5 lg:short:p-4" aria-labelledby="next-off">
        <h2 id="next-off" class="text-sm font-semibold">Next time off</h2>
        <Skeleton v-if="requests === null" class="mt-4 h-20 w-full" />
        <div v-else-if="upcoming" class="mt-4 flex flex-1 flex-col justify-between gap-3">
          <div>
            <p class="text-2xl font-bold tracking-tight">{{ countdown }}</p>
            <p class="mt-1 text-sm text-muted-foreground">
              {{ formatLongDate(upcoming.startDate) }}
              <template v-if="upcoming.endDate !== upcoming.startDate">
                to {{ formatLongDate(upcoming.endDate) }}</template
              >
            </p>
          </div>
          <div class="flex items-center gap-2">
            <StatusBadge :status="upcoming.status" />
            <span class="text-sm text-muted-foreground">{{ pluralDays(upcoming.workingDays, 'vacation day') }}</span>
            <button class="ml-auto text-sm font-medium text-teal-700 hover:underline" @click="openDetail(upcoming.id)">
              Details
            </button>
          </div>
        </div>
        <div v-else class="mt-4 flex flex-1 flex-col items-start justify-center gap-3">
          <p class="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarClock class="size-4" /> Nothing planned yet.
          </p>
          <Button size="sm" variant="outline" @click="openCreate">Plan some time off</Button>
        </div>
      </section>
      <section
        class="hidden flex-col rounded-xl border bg-card p-5 sm:flex lg:short:p-4 @2xl:col-span-2 @4xl:col-span-1 @2xl:@max-4xl:flex-row @2xl:@max-4xl:items-center @2xl:@max-4xl:gap-6"
        aria-labelledby="per-month"
      >
        <h2 id="per-month" class="text-sm font-semibold @2xl:@max-4xl:shrink-0">Days per month · {{ balanceYear }}</h2>
        <Skeleton v-if="!balance" class="mt-4 h-24 w-full @2xl:@max-4xl:mt-0 @2xl:@max-4xl:h-14" />
        <div v-else class="mt-4 flex flex-1 flex-col justify-end @2xl:@max-4xl:mt-0">
          <div class="flex h-20 items-end gap-1 @2xl:@max-4xl:h-10">
            <div
              v-for="m in months"
              :key="m.month"
              class="flex h-full flex-1 flex-col justify-end"
              :title="`${MONTH_NAMES[m.month - 1]}: ${m.approvedDays} approved, ${m.pendingDays} pending`"
            >
              <span class="sr-only"
                >{{ MONTH_NAMES[m.month - 1] }}: {{ m.approvedDays }} approved, {{ m.pendingDays }} pending</span
              >
              <span
                v-if="m.pendingDays"
                class="rounded-t-sm bg-amber-400 transition-[height] duration-500"
                :style="{ height: `${(m.pendingDays / monthMax) * 100}%` }"
                aria-hidden="true"
              />
              <span
                :class="['bg-teal-700 transition-[height] duration-500', !m.pendingDays && 'rounded-t-sm']"
                :style="{ height: `${(m.approvedDays / monthMax) * 100}%`, minHeight: '2px' }"
                aria-hidden="true"
              />
            </div>
          </div>
          <div class="mt-1.5 flex gap-1 text-center text-[10px] text-muted-foreground" aria-hidden="true">
            <span v-for="(l, i) in MONTH_LETTERS" :key="i" class="flex-1">{{ l }}</span>
          </div>
        </div>
      </section>
    </div>

    <!-- A size container too: below 56rem Submitted, and below 64rem the reason, move under the dates. -->
    <section
      class="@container flex flex-col overflow-hidden rounded-xl border bg-card lg:min-h-56 lg:flex-1"
      aria-label="Your requests"
    >
      <div class="scrollbar-none shrink-0 overflow-x-auto border-b p-3">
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
        <button class="font-medium text-teal-700 hover:underline" @click="openCreate">Plan some time off</button>.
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
                {{ pluralDays(r.workingDays, 'working day') }} · submitted {{ formatTimestampDate(r.createdAt) }}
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

        <Table class="hidden md:table" container-class="min-h-0 flex-1 max-md:hidden lg:overflow-y-auto">
          <TableHeader class="table-sticky-head">
            <TableRow class="hover:bg-transparent">
              <SortableHead class="pl-4" field="startDate" label="Dates" :current="sort" @sort="sortBy" />
              <TableHead
                ><span class="@[56rem]:hidden">Days</span
                ><span class="hidden @[56rem]:inline">Working days</span></TableHead
              >
              <!-- Takes the room left over and truncates, so a long reason never pushes the actions out. -->
              <TableHead class="hidden w-full @[64rem]:table-cell">Reason</TableHead>
              <SortableHead field="status" label="Status" :current="sort" @sort="sortBy" />
              <SortableHead
                class="hidden @[56rem]:table-cell"
                field="createdAt"
                label="Submitted"
                :current="sort"
                @sort="sortBy"
              />
              <TableHead class="pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="r in visible" :key="r.id">
              <TableCell class="pl-4">
                <p class="font-medium">{{ formatRange(r.startDate, r.endDate) }}</p>
                <!-- One line: the reason gives way (truncated, full text on hover) before the submission date. -->
                <p class="flex text-xs text-muted-foreground @[64rem]:hidden">
                  <span v-if="r.reason" class="max-w-40 truncate" :title="r.reason">{{ r.reason }}</span>
                  <span class="shrink-0 whitespace-pre @[56rem]:hidden"
                    >{{ r.reason ? ' · ' : '' }}Submitted {{ formatTimestampDate(r.createdAt) }}</span
                  >
                </p>
              </TableCell>
              <TableCell class="tabular-nums">{{ r.workingDays ?? '–' }}</TableCell>
              <TableCell
                class="hidden max-w-0 truncate text-muted-foreground @[64rem]:table-cell"
                :title="r.reason ?? undefined"
                >{{ r.reason ?? '—' }}</TableCell
              >
              <TableCell>
                <StatusBadge :status="r.status" />
                <p
                  v-if="r.status === RequestStatus.REJECTED && r.reviewComment"
                  class="mt-1 max-w-36 truncate text-xs text-muted-foreground @[56rem]:max-w-56"
                  :title="r.reviewComment"
                >
                  “{{ r.reviewComment }}”
                </p>
              </TableCell>
              <TableCell class="hidden text-muted-foreground @[56rem]:table-cell">{{
                formatTimestampDate(r.createdAt)
              }}</TableCell>
              <TableCell class="pr-4 text-right">
                <MyRequestActions :request="r" @details="openDetail(r.id)" @edit="openEdit(r)" @cancel="askCancel(r)" />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </template>
    </section>

    <!-- Phones: the main action stays one thumb away, above the bottom navigation. -->
    <Button
      class="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-lg shadow-teal-900/25 sm:hidden"
      aria-label="New request"
      @click="openCreate"
      ><Plus class="size-6"
    /></Button>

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
