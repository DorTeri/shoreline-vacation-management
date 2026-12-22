<script setup lang="ts">
import { ChevronLeft, ChevronRight, Download } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { requestsApi, usersApi } from '@/api'
import { toApiError } from '@/api/http'
import ErrorAlert from '@/components/ErrorAlert.vue'
import SortableHead from '@/components/SortableHead.vue'
import RequestDetailDialog from '@/components/requests/RequestDetailDialog.vue'
import StatusBadge from '@/components/requests/StatusBadge.vue'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAsyncData } from '@/composables/useAsyncData'
import { useDeepLinkDialog } from '@/composables/useDeepLinkDialog'
import { formatRange, formatTimestampDate, today } from '@/lib/dates'
import { isUuid, queryPage, queryString } from '@/lib/query'
import { plural } from '@/lib/plural'
import { DEFAULT_SORT, isSortField, nextSort } from '@/lib/sorting'
import { ALL, isRequestStatus, STATUS_META, STATUSES, type StatusFilter } from '@/lib/status'
import { useNotificationsStore } from '@/stores/notifications'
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
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Review requests</h1>
        <p class="text-sm text-muted-foreground">Approve or reject the team's vacation requests.</p>
      </div>
      <Button variant="outline" :disabled="exporting" @click="exportCsv"
        ><Download /> {{ exporting ? 'Exporting…' : 'Export CSV' }}</Button
      >
    </div>

    <Card class="gap-0 p-0">
      <div class="flex flex-wrap items-center gap-3 border-b p-3">
        <Select v-model="status">
          <SelectTrigger class="w-full sm:w-44" aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem :value="ALL">All statuses</SelectItem>
            <SelectItem v-for="s in STATUSES" :key="s" :value="s">{{ STATUS_META[s].label }}</SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="userId">
          <SelectTrigger class="w-full sm:w-52" aria-label="Filter by employee"><SelectValue /></SelectTrigger>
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
      <div v-else-if="!result" class="space-y-3 p-4"><Skeleton v-for="i in 5" :key="i" class="h-6 w-full" /></div>
      <p v-else-if="result.items.length === 0" class="py-10 text-center text-sm text-muted-foreground">
        No requests match these filters.
      </p>
      <div v-else :class="loading ? 'opacity-60' : ''">
        <!-- Phones: one card per request; Review opens the dialog with Approve / Reject. -->
        <ul class="divide-y md:hidden">
          <li v-for="r in result.items" :key="r.id" class="flex items-start justify-between gap-3 p-4">
            <div class="min-w-0 space-y-1 text-sm">
              <p class="font-medium">{{ r.user?.fullName }}</p>
              <p>
                {{ formatRange(r.startDate, r.endDate) }}
                <span class="text-muted-foreground">· {{ plural(r.workingDays, 'working day') }}</span>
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
            <TableRow>
              <SortableHead class="pl-4" field="employee" label="Employee" :current="sort" @sort="sortBy" />
              <SortableHead field="startDate" label="Dates" :current="sort" @sort="sortBy" />
              <TableHead>Working days</TableHead>
              <TableHead>Reason</TableHead>
              <SortableHead field="status" label="Status" :current="sort" @sort="sortBy" />
              <SortableHead field="createdAt" label="Submitted" :current="sort" @sort="sortBy" />
              <TableHead class="pr-4 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="r in result.items" :key="r.id" class="cursor-pointer" @click="openDetail(r.id)">
              <TableCell class="pl-4">
                <p class="font-medium">{{ r.user?.fullName }}</p>
                <p class="text-xs text-muted-foreground">{{ r.user?.email }}</p>
              </TableCell>
              <TableCell>{{ formatRange(r.startDate, r.endDate) }}</TableCell>
              <TableCell class="tabular-nums">{{ r.workingDays }}</TableCell>
              <TableCell class="max-w-48 truncate text-muted-foreground">{{ r.reason ?? '—' }}</TableCell>
              <TableCell><StatusBadge :status="r.status" /></TableCell>
              <TableCell class="text-muted-foreground">{{ formatTimestampDate(r.createdAt) }}</TableCell>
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
    </Card>

    <RequestDetailDialog v-model:open="detailOpen" :request-id="detailId" @changed="reload" />
  </div>
</template>
