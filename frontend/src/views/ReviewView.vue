<script setup lang="ts">
import { MousePointerClick, ChevronLeft, ChevronRight, Download } from '@lucide/vue'
import { useMediaQuery } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { requestsApi, usersApi } from '@/api'
import { toApiError } from '@/api/http'
import PageHeader from '@/components/common/PageHeader.vue'
import ErrorAlert from '@/components/ErrorAlert.vue'
import SortableHead from '@/components/SortableHead.vue'
import RequestDetail from '@/components/requests/RequestDetail.vue'
import RequestDetailDialog from '@/components/requests/RequestDetailDialog.vue'
import StatusBadge from '@/components/requests/StatusBadge.vue'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAsyncData } from '@/composables/useAsyncData'
import { useDeepLinkDialog } from '@/composables/useDeepLinkDialog'
import { formatRange, formatTimestampDate, today } from '@/lib/dates'
import { isUuid, queryPage, queryString } from '@/lib/query'
import { initials } from '@/lib/people'
import { plural, pluralDays } from '@/lib/plural'
import { DEFAULT_SORT, isSortField, nextSort } from '@/lib/sorting'
import { ALL, isRequestStatus, STATUS_META, STATUSES, type StatusFilter } from '@/lib/status'
import { useNotificationsStore } from '@/stores/notifications'
import { useSummaryStore } from '@/stores/summary'
import {
  RequestStatus,
  Role,
  type RequestFilters,
  type RequestSort,
  type RequestSortField,
  type User,
} from '@/types/api'

const PAGE_SIZE = 10

const route = useRoute()
const router = useRouter()

// Filters live in the URL: shareable, survive a reload, back button works.
// Values that are not valid (hand-edited URL) fall back to the defaults instead of reaching the API.
const status = computed<StatusFilter>({
  get: () => {
    const q = queryString(route.query.status)
    return q === ALL || isRequestStatus(q) ? q : RequestStatus.PENDING
  },
  set: (v) => updateQuery({ status: v, page: undefined }),
})
const userId = computed<string>({
  get: () => {
    const q = queryString(route.query.userId)
    return isUuid(q) ? q : ALL
  },
  set: (v) => updateQuery({ userId: v === ALL ? undefined : v, page: undefined }),
})
const page = computed(() => queryPage(route.query.page))
// Sorting lives in the URL too (?sort=employee&order=asc). The default is left out of the URL.
const sort = computed<RequestSort>(() => {
  const field = queryString(route.query.sort)
  const order = queryString(route.query.order)
  return isSortField(field) && (order === 'asc' || order === 'desc') ? { sort: field, order } : DEFAULT_SORT
})
function sortBy(field: RequestSortField) {
  const next = nextSort(sort.value, field)
  const isDefault = next.sort === DEFAULT_SORT.sort && next.order === DEFAULT_SORT.order
  updateQuery({ sort: isDefault ? undefined : next.sort, order: isDefault ? undefined : next.order, page: undefined })
}
/** Phones have no column headers: one select with every column and direction. */
const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'createdAt:desc', label: 'Newest submitted' },
  { value: 'createdAt:asc', label: 'Oldest submitted' },
  { value: 'startDate:asc', label: 'Dates, soonest first' },
  { value: 'startDate:desc', label: 'Dates, latest first' },
  { value: 'employee:asc', label: 'Employee, A to Z' },
  { value: 'employee:desc', label: 'Employee, Z to A' },
  { value: 'status:asc', label: 'Status, pending first' },
  { value: 'status:desc', label: 'Status, cancelled first' },
]
const sortOption = computed<string>({
  get: () => `${sort.value.sort}:${sort.value.order}`,
  set: (v) => {
    const [field, order] = v.split(':')
    const isDefault = field === DEFAULT_SORT.sort && order === DEFAULT_SORT.order
    updateQuery({ sort: isDefault ? undefined : field, order: isDefault ? undefined : order, page: undefined })
  },
})

/** Filter and page changes are pushed, so the back button returns to the previous filter. */
function updateQuery(patch: Record<string, string | undefined>, options: { replace?: boolean } = {}) {
  const location = { query: { ...route.query, ...patch } }
  void (options.replace ? router.replace(location) : router.push(location))
}

const filters = computed<RequestFilters>(() => ({
  status: status.value === ALL ? undefined : status.value,
  userId: userId.value === ALL ? undefined : userId.value,
}))

const {
  data: result,
  loading,
  error,
  reload,
} = useAsyncData(() => requestsApi.list({ ...filters.value, ...sort.value, page: page.value, pageSize: PAGE_SIZE }))
// Sources are plain values, so other query changes (such as ?open=) do not reload the list.
watch([status, userId, page, () => sort.value.sort, () => sort.value.order], reload, { immediate: true })
// A new request (or another validator's decision) arrives as a notification: show it without a manual refresh.
const notifications = useNotificationsStore()
watch(() => notifications.arrivals, reload)

// The page can disappear under the user, e.g. after approving the last pending request of the last page.
watch(result, (r) => {
  if (r && page.value > Math.max(r.totalPages, 1)) {
    updateQuery({ page: r.totalPages > 1 ? String(r.totalPages) : undefined }, { replace: true })
  }
})

const users = ref<User[]>([])
const exporting = ref(false)
const { isOpen: detailOpen, id: detailId, show: openDetail } = useDeepLinkDialog()
const summary = useSummaryStore()
// Wide screens show the request beside the table; smaller ones open it in a dialog.
const wide = useMediaQuery('(min-width: 1280px)')
const dialogOpen = computed({
  get: () => detailOpen.value && !wide.value,
  set: (value: boolean) => (detailOpen.value = value),
})
const isSelected = (id: string) => wide.value && detailOpen.value && detailId.value === id

usersApi
  .list(Role.REQUESTER)
  .then((list) => (users.value = list))
  .catch((e: unknown) => toast.error('Could not load the employee filter.', { description: toApiError(e).message }))

async function exportCsv() {
  exporting.value = true
  try {
    const blob = await requestsApi.exportCsv(filters.value)
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: `vacation-requests-${today()}.csv` })
    document.body.append(a)
    a.click()
    a.remove()
    // Revoking right after click() can cancel the download in some browsers: give it time to start.
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  } catch (e) {
    toast.error(toApiError(e).message)
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader title="Review requests" description="Approve or reject the team's vacation requests.">
      <Button variant="outline" :disabled="exporting" @click="exportCsv"
        ><Download /> {{ exporting ? 'Exporting…' : 'Export CSV' }}</Button
      >
    </PageHeader>

    <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section class="overflow-hidden rounded-xl border bg-card" aria-label="Requests">
        <div class="flex flex-wrap items-center gap-2 border-b p-3">
          <div class="-mx-1 max-w-full overflow-x-auto px-1 [scrollbar-width:none]">
            <Tabs v-model="status">
              <TabsList>
                <TabsTrigger :value="ALL">All</TabsTrigger>
                <TabsTrigger v-for="s in STATUSES" :key="s" :value="s">
                  {{ STATUS_META[s].label }}
                  <span
                    v-if="s === RequestStatus.PENDING && summary.pendingCount"
                    class="ml-1 rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800 tabular-nums"
                    >{{ summary.pendingCount }}</span
                  >
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <Select v-model="userId">
            <SelectTrigger class="w-full sm:w-48" aria-label="Filter by employee"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem :value="ALL">All employees</SelectItem>
              <SelectItem v-for="u in users" :key="u.id" :value="u.id">{{ u.fullName }}</SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="sortOption">
            <SelectTrigger class="w-full md:hidden" aria-label="Sort by"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="o in SORT_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</SelectItem>
            </SelectContent>
          </Select>
          <span v-if="result" class="ml-auto text-sm text-muted-foreground">{{ plural(result.total, 'request') }}</span>
        </div>

        <div v-if="error" class="p-4"><ErrorAlert :message="error.message" @retry="reload" /></div>
        <div v-else-if="!result" class="space-y-3 p-4"><Skeleton v-for="i in 5" :key="i" class="h-8 w-full" /></div>
        <p v-else-if="result.items.length === 0" class="py-12 text-center text-sm text-muted-foreground">
          No requests match these filters.
        </p>
        <div v-else :class="loading ? 'opacity-60 transition-opacity' : ''">
          <!-- Phones: one card per request; Review opens the dialog with Approve / Reject. -->
          <ul class="divide-y md:hidden">
            <li v-for="r in result.items" :key="r.id" class="flex items-start justify-between gap-3 p-4">
              <div class="min-w-0 space-y-1 text-sm">
                <p class="font-semibold">{{ r.user?.fullName }}</p>
                <p>
                  {{ formatRange(r.startDate, r.endDate) }}
                  <span class="text-muted-foreground">· {{ pluralDays(r.workingDays) }}</span>
                </p>
                <p v-if="r.reason" class="truncate text-muted-foreground">{{ r.reason }}</p>
                <StatusBadge :status="r.status" />
              </div>
              <Button
                size="sm"
                :variant="r.status === RequestStatus.PENDING ? 'default' : 'outline'"
                @click="openDetail(r.id)"
              >
                {{ r.status === RequestStatus.PENDING ? 'Review' : 'View' }}
              </Button>
            </li>
          </ul>

          <Table class="hidden md:table">
            <TableHeader>
              <TableRow class="bg-muted/40 hover:bg-muted/40">
                <SortableHead class="pl-4" field="employee" label="Employee" :current="sort" @sort="sortBy" />
                <SortableHead field="startDate" label="Dates" :current="sort" @sort="sortBy" />
                <TableHead>Days</TableHead>
                <TableHead class="xl:hidden 2xl:table-cell">Reason</TableHead>
                <SortableHead field="status" label="Status" :current="sort" @sort="sortBy" />
                <SortableHead field="createdAt" label="Submitted" :current="sort" @sort="sortBy" />
                <TableHead class="pr-4 text-right"><span class="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="r in result.items"
                :key="r.id"
                :class="[
                  'cursor-pointer',
                  isSelected(r.id) && 'bg-teal-50/70 shadow-[inset_3px_0_0_var(--color-teal-700)] hover:bg-teal-50/70',
                ]"
                :aria-selected="isSelected(r.id) || undefined"
                @click="openDetail(r.id)"
              >
                <TableCell class="pl-4">
                  <div class="flex items-center gap-3">
                    <span
                      class="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-700 xl:hidden 2xl:flex"
                      aria-hidden="true"
                      >{{ initials(r.user?.fullName) }}</span
                    >
                    <div class="min-w-0">
                      <p class="truncate font-semibold">{{ r.user?.fullName }}</p>
                      <p class="truncate text-xs text-muted-foreground">{{ r.user?.email }}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell class="whitespace-nowrap">{{ formatRange(r.startDate, r.endDate) }}</TableCell>
                <TableCell class="tabular-nums">{{ r.workingDays ?? '–' }}</TableCell>
                <TableCell class="max-w-44 truncate text-muted-foreground xl:hidden 2xl:table-cell">{{
                  r.reason ?? '—'
                }}</TableCell>
                <TableCell><StatusBadge :status="r.status" /></TableCell>
                <TableCell class="whitespace-nowrap text-muted-foreground">{{
                  formatTimestampDate(r.createdAt)
                }}</TableCell>
                <TableCell class="pr-4 text-right">
                  <Button
                    size="sm"
                    :variant="r.status === RequestStatus.PENDING ? 'default' : 'ghost'"
                    @click.stop="openDetail(r.id)"
                  >
                    {{ r.status === RequestStatus.PENDING ? 'Review' : 'View' }}
                  </Button>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <div v-if="result && result.totalPages > 1" class="flex items-center justify-end gap-2 border-t p-3 text-sm">
          <span class="text-muted-foreground">Page {{ result.page }} of {{ result.totalPages }}</span>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label="Previous page"
            :disabled="page <= 1"
            @click="updateQuery({ page: String(page - 1) })"
            ><ChevronLeft
          /></Button>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label="Next page"
            :disabled="page >= result.totalPages"
            @click="updateQuery({ page: String(page + 1) })"
            ><ChevronRight
          /></Button>
        </div>
      </section>

      <aside
        v-if="wide"
        class="sticky top-8 max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-xl border bg-card p-5"
        aria-label="Request details"
      >
        <RequestDetail
          v-if="detailOpen && detailId"
          :request-id="detailId"
          variant="panel"
          @changed="reload"
          @close="detailOpen = false"
        />
        <div v-else class="flex flex-col items-center gap-3 py-16 text-center">
          <span class="flex size-12 items-center justify-center rounded-full bg-teal-50 text-teal-700"
            ><MousePointerClick class="size-5"
          /></span>
          <p class="font-semibold">Select a request</p>
          <p class="max-w-60 text-sm text-muted-foreground">
            Its dates, the employee's balance, who else is off and the history appear here.
          </p>
        </div>
      </aside>
    </div>

    <RequestDetailDialog v-model:open="dialogOpen" :request-id="detailId" @changed="reload" />
  </div>
</template>
