<script setup lang="ts">
import { Ban, Eye, Pencil, Plus } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { requestsApi, usersApi } from '@/api'
import { toApiError } from '@/api/http'
import ErrorAlert from '@/components/ErrorAlert.vue'
import BalanceCard from '@/components/requests/BalanceCard.vue'
import RequestDetailDialog from '@/components/requests/RequestDetailDialog.vue'
import RequestFormDialog from '@/components/requests/RequestFormDialog.vue'
import StatusBadge from '@/components/requests/StatusBadge.vue'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useAsyncData } from '@/composables/useAsyncData'
import { useDeepLinkDialog } from '@/composables/useDeepLinkDialog'
import { formatDate, formatRange, today } from '@/lib/dates'
import { ALL, STATUS_META, STATUSES, type StatusFilter } from '@/lib/status'
import { RequestStatus, type VacationRequest } from '@/types/api'

const tab = ref<StatusFilter>(ALL)
const currentYear = Number(today().slice(0, 4))
const balanceYears = [currentYear, currentYear + 1]
const balanceYear = ref(currentYear)

const formOpen = ref(false)
const editing = ref<VacationRequest | null>(null)
const { isOpen: detailOpen, id: detailId, show: openDetail } = useDeepLinkDialog()

const { data: requests, error: requestsError, reload: loadRequests } = useAsyncData(() => requestsApi.mine())
const { data: balance, error: balanceError, reload: loadBalance } = useAsyncData(() => usersApi.myBalance(balanceYear.value))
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

const counts = computed(() => {
  const list = requests.value ?? []
  const c: Record<StatusFilter, number> = { ALL: list.length, PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 }
  for (const r of list) c[r.status]++
  return c
})
const visible = computed(() => (tab.value === ALL ? requests.value : requests.value?.filter((r) => r.status === tab.value)) ?? [])

function openCreate() {
  editing.value = null
  formOpen.value = true
}
function openEdit(r: VacationRequest) {
  editing.value = r
  formOpen.value = true
}

async function cancel(r: VacationRequest) {
  if (!window.confirm(`Cancel your vacation ${formatRange(r.startDate, r.endDate)}?`)) return
  try {
    await requestsApi.cancel(r.id)
    toast.success('Request cancelled')
    await load()
  } catch (e) {
    toast.error(toApiError(e).message)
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
      <BalanceCard v-model:year="balanceYear" :balance="balance" :years="balanceYears" :error="balanceError?.message" @retry="loadBalance" />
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
      <div class="border-b p-3">
        <Tabs v-model="tab">
          <TabsList>
            <TabsTrigger :value="ALL">All ({{ counts.ALL }})</TabsTrigger>
            <TabsTrigger v-for="s in STATUSES" :key="s" :value="s">{{ STATUS_META[s].label }} ({{ counts[s] }})</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead class="pl-4">Dates</TableHead>
            <TableHead>Working days</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Submitted</TableHead>
            <TableHead class="pr-4 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-if="requestsError">
            <TableCell colspan="6" class="p-4"><ErrorAlert :message="requestsError.message" @retry="loadRequests" /></TableCell>
          </TableRow>
          <template v-else-if="requests === null">
            <TableRow v-for="i in 3" :key="i"><TableCell colspan="6" class="px-4"><Skeleton class="h-6 w-full" /></TableCell></TableRow>
          </template>
          <TableRow v-else-if="visible.length === 0">
            <TableCell colspan="6" class="py-10 text-center text-muted-foreground">
              No requests here yet. <button class="text-primary hover:underline" @click="openCreate">Plan some time off</button>.
            </TableCell>
          </TableRow>
          <TableRow v-for="r in requestsError ? [] : visible" :key="r.id">
            <TableCell class="pl-4 font-medium">{{ formatRange(r.startDate, r.endDate) }}</TableCell>
            <TableCell class="tabular-nums">{{ r.workingDays }}</TableCell>
            <TableCell class="max-w-56 truncate text-muted-foreground">{{ r.reason ?? '—' }}</TableCell>
            <TableCell>
              <StatusBadge :status="r.status" />
              <p v-if="r.status === RequestStatus.REJECTED && r.reviewComment" class="mt-1 max-w-56 truncate text-xs text-muted-foreground" :title="r.reviewComment">
                “{{ r.reviewComment }}”
              </p>
            </TableCell>
            <TableCell class="text-muted-foreground">{{ formatDate(r.createdAt.slice(0, 10)) }}</TableCell>
            <TableCell class="pr-4 text-right">
              <TooltipProvider>
                <div class="flex justify-end gap-1">
                  <Tooltip>
                    <TooltipTrigger as-child><Button size="icon-sm" variant="ghost" aria-label="Details and history" @click="openDetail(r.id)"><Eye /></Button></TooltipTrigger>
                    <TooltipContent>Details and history</TooltipContent>
                  </Tooltip>
                  <template v-if="r.status === RequestStatus.PENDING">
                    <Tooltip>
                      <TooltipTrigger as-child><Button size="icon-sm" variant="ghost" aria-label="Edit" @click="openEdit(r)"><Pencil /></Button></TooltipTrigger>
                      <TooltipContent>Edit</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger as-child><Button size="icon-sm" variant="ghost" class="text-destructive" aria-label="Cancel" @click="cancel(r)"><Ban /></Button></TooltipTrigger>
                      <TooltipContent>Cancel request</TooltipContent>
                    </Tooltip>
                  </template>
                </div>
              </TooltipProvider>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </Card>

    <RequestFormDialog v-model:open="formOpen" :request="editing" @saved="load" />
    <RequestDetailDialog v-model:open="detailOpen" :request-id="detailId" />
  </div>
</template>
