<script setup lang="ts">
import { Pencil, Search, UserCheck, UserPlus, UserX } from '@lucide/vue'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { employeesApi } from '@/api'
import { toApiError, type ApiError } from '@/api/http'
import EmployeeFormDialog from '@/components/employees/EmployeeFormDialog.vue'
import ErrorAlert from '@/components/ErrorAlert.vue'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAsyncData } from '@/composables/useAsyncData'
import { RouteName } from '@/router/names'
import { ErrorCode, RequestStatus, type Employee } from '@/types/api'

const { data: employees, loading, error, reload } = useAsyncData(employeesApi.list)
void reload()

// A team fits in one response, so search and the status filter run in the browser.
const ACCOUNT_FILTERS = { ALL: 'All employees', ACTIVE: 'Active', INACTIVE: 'Inactive' } as const
type AccountFilter = keyof typeof ACCOUNT_FILTERS
const search = ref('')
const accountFilter = ref<AccountFilter>('ALL')

const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  return (employees.value ?? []).filter(
    (e) =>
      (accountFilter.value === 'ALL' || e.isActive === (accountFilter.value === 'ACTIVE')) &&
      (!term || e.fullName.toLowerCase().includes(term) || e.email.includes(term)),
  )
})
const activeCount = computed(() => employees.value?.filter((e) => e.isActive).length ?? 0)

// ---------- Create / edit ----------
const formOpen = ref(false)
const editing = ref<Employee | null>(null)

function openForm(employee: Employee | null) {
  editing.value = employee
  formOpen.value = true
}

// ---------- Deactivate (confirmed) / reactivate ----------
const deactivateTarget = ref<Employee | null>(null)
const deactivateError = ref<ApiError | null>(null)
const busyId = ref<string | null>(null)

function askDeactivate(employee: Employee) {
  deactivateError.value = null
  deactivateTarget.value = employee
}

function onDeactivateDialogOpen(isOpen: boolean) {
  if (!isOpen && !busyId.value) deactivateTarget.value = null
}

async function confirmDeactivate() {
  const target = deactivateTarget.value
  if (!target) return
  busyId.value = target.id
  deactivateError.value = null
  try {
    await employeesApi.deactivate(target.id)
    toast.success(`${target.fullName} has been deactivated`, { description: 'Their history is kept.' })
    deactivateTarget.value = null
    await reload()
  } catch (e) {
    // Stays open: the message explains what to do first (e.g. resolve pending requests).
    deactivateError.value = toApiError(e)
  } finally {
    busyId.value = null
  }
}

async function reactivate(employee: Employee) {
  busyId.value = employee.id
  try {
    await employeesApi.reactivate(employee.id)
    toast.success(`${employee.fullName} can sign in again`)
    await reload()
  } catch (e) {
    toast.error(toApiError(e).message)
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Employees</h1>
        <p class="text-sm text-muted-foreground">Create requester accounts and set each one's yearly allowance.</p>
      </div>
      <Button @click="openForm(null)"><UserPlus /> New employee</Button>
    </div>

    <Card class="gap-0 p-0">
      <div class="flex flex-wrap items-center gap-3 border-b p-3">
        <div class="relative w-full sm:w-64">
          <Search class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input v-model="search" type="search" placeholder="Search name or email" class="pl-8" aria-label="Search" />
        </div>
        <Select v-model="accountFilter">
          <SelectTrigger class="w-full sm:w-44" aria-label="Filter by account status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem v-for="(label, value) in ACCOUNT_FILTERS" :key="value" :value="value">{{ label }}</SelectItem>
          </SelectContent>
        </Select>
        <span v-if="employees" class="ml-auto text-sm text-muted-foreground">
          {{ activeCount }} active · {{ employees.length - activeCount }} inactive
        </span>
      </div>

      <div v-if="error" class="p-4"><ErrorAlert :message="error.message" @retry="reload" /></div>
      <div v-else-if="!employees" class="space-y-3 p-4"><Skeleton v-for="i in 4" :key="i" class="h-6 w-full" /></div>
      <p v-else-if="employees.length === 0" class="py-10 text-center text-sm text-muted-foreground">
        No employees yet. Create the first one with “New employee”.
      </p>
      <p v-else-if="visible.length === 0" class="py-10 text-center text-sm text-muted-foreground">
        No employees match this search.
      </p>
      <div v-else :class="loading ? 'opacity-60' : ''">
        <!-- Phones: one card per employee. -->
        <ul class="divide-y md:hidden">
          <li v-for="e in visible" :key="e.id" class="flex items-start justify-between gap-3 p-4">
            <div class="min-w-0 space-y-1 text-sm">
              <p class="font-medium" :class="!e.isActive && 'text-muted-foreground'">{{ e.fullName }}</p>
              <p class="truncate text-muted-foreground">{{ e.email }}</p>
              <p>
                <span class="tabular-nums">{{ e.annualAllowance }}</span> days / year
                <span
                  class="ml-2 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium"
                  :class="
                    e.isActive
                      ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                      : 'border-neutral-200 bg-neutral-100 text-neutral-600'
                  "
                  >{{ e.isActive ? 'Active' : 'Inactive' }}</span
                >
              </p>
            </div>
            <div class="flex shrink-0 gap-1">
              <Button size="icon-sm" variant="outline" :aria-label="`Edit ${e.fullName}`" @click="openForm(e)"
                ><Pencil
              /></Button>
              <Button
                v-if="e.isActive"
                size="icon-sm"
                variant="outline"
                class="text-destructive"
                :aria-label="`Deactivate ${e.fullName}`"
                @click="askDeactivate(e)"
                ><UserX
              /></Button>
              <Button
                v-else
                size="icon-sm"
                variant="outline"
                :disabled="busyId === e.id"
                :aria-label="`Reactivate ${e.fullName}`"
                @click="reactivate(e)"
                ><UserCheck
              /></Button>
            </div>
          </li>
        </ul>

        <Table class="hidden md:table">
          <TableHeader>
            <TableRow>
              <TableHead class="pl-4">Employee</TableHead>
              <TableHead>Annual allowance</TableHead>
              <TableHead>Status</TableHead>
              <TableHead class="pr-4 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="e in visible" :key="e.id">
              <TableCell class="pl-4">
                <p class="font-medium" :class="!e.isActive && 'text-muted-foreground'">{{ e.fullName }}</p>
                <p class="text-xs text-muted-foreground">{{ e.email }}</p>
              </TableCell>
              <TableCell class="tabular-nums">{{ e.annualAllowance }} working days</TableCell>
              <TableCell>
                <span
                  class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium"
                  :class="
                    e.isActive
                      ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                      : 'border-neutral-200 bg-neutral-100 text-neutral-600'
                  "
                >
                  <span class="size-1.5 rounded-full" :class="e.isActive ? 'bg-emerald-600' : 'bg-neutral-400'" />
                  {{ e.isActive ? 'Active' : 'Inactive' }}
                </span>
              </TableCell>
              <TableCell class="pr-4">
                <div class="flex justify-end gap-1">
                  <Tooltip>
                    <TooltipTrigger as-child
                      ><Button size="icon-sm" variant="ghost" :aria-label="`Edit ${e.fullName}`" @click="openForm(e)"
                        ><Pencil /></Button
                    ></TooltipTrigger>
                    <TooltipContent>Edit</TooltipContent>
                  </Tooltip>
                  <Tooltip v-if="e.isActive">
                    <TooltipTrigger as-child
                      ><Button
                        size="icon-sm"
                        variant="ghost"
                        class="text-destructive"
                        :aria-label="`Deactivate ${e.fullName}`"
                        @click="askDeactivate(e)"
                        ><UserX /></Button
                    ></TooltipTrigger>
                    <TooltipContent>Deactivate</TooltipContent>
                  </Tooltip>
                  <Tooltip v-else>
                    <TooltipTrigger as-child
                      ><Button
                        size="icon-sm"
                        variant="ghost"
                        :disabled="busyId === e.id"
                        :aria-label="`Reactivate ${e.fullName}`"
                        @click="reactivate(e)"
                        ><UserCheck /></Button
                    ></TooltipTrigger>
                    <TooltipContent>Reactivate</TooltipContent>
                  </Tooltip>
                </div>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </Card>

    <EmployeeFormDialog v-model:open="formOpen" :employee="editing" @saved="reload" />

    <AlertDialog :open="deactivateTarget !== null" @update:open="onDeactivateDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Deactivate {{ deactivateTarget?.fullName }}?</AlertDialogTitle>
          <AlertDialogDescription>
            They will no longer be able to sign in, and any open session ends. Their requests, history and approved
            vacations are kept, and you can reactivate the account at any time.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Alert v-if="deactivateError" variant="destructive">
          <AlertDescription class="space-y-2">
            <p>{{ deactivateError.message }}</p>
            <RouterLink
              v-if="deactivateError.code === ErrorCode.PENDING_REQUESTS_EXIST && deactivateTarget"
              :to="{
                name: RouteName.REVIEW,
                query: { status: RequestStatus.PENDING, userId: deactivateTarget.id },
              }"
              class="font-medium underline underline-offset-4"
              >Review their pending requests</RouterLink
            >
          </AlertDescription>
        </Alert>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="!!busyId">Keep active</AlertDialogCancel>
          <Button variant="destructive" :disabled="!!busyId" @click="confirmDeactivate">{{
            busyId ? 'Deactivating…' : 'Deactivate'
          }}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
