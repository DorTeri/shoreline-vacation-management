<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { requestsApi, usersApi } from '@/api'
import { toApiError } from '@/api/http'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { calendarDays, today, workingDays } from '@/lib/dates'
import { REASON_MAX_LENGTH, type Balance, type VacationRequest } from '@/types/api'

const props = defineProps<{
  /** Request to edit; omit to create. */
  request?: VacationRequest | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [VacationRequest] }>()

const form = reactive({ startDate: '', endDate: '', reason: '' })
const fieldErrors = ref<Record<string, string>>({})
const serverError = ref<string | null>(null)
const submitting = ref(false)
const minDate = today()
const isEdit = computed(() => !!props.request)

// Balance of the year the vacation starts in (a request in January is checked against next year's allowance).
const balance = ref<Balance | null>(null)
watch(
  () => form.startDate.slice(0, 4),
  async (year) => {
    balance.value = null
    if (open.value && /^\d{4}$/.test(year)) balance.value = await usersApi.myBalance(Number(year)).catch(() => null)
  },
)

watch(open, (isOpen) => {
  if (!isOpen) {
    form.startDate = '' // so reopening always refetches the balance
    return
  }
  form.startDate = props.request?.startDate ?? ''
  form.endDate = props.request?.endDate ?? ''
  form.reason = props.request?.reason ?? ''
  fieldErrors.value = {}
  serverError.value = null
})

// Keep the end date sensible when the start date moves past it.
watch(
  () => form.startDate,
  (start) => {
    if (start && (!form.endDate || form.endDate < start)) form.endDate = start
  },
)

const preview = computed(() => {
  if (!form.startDate || !form.endDate || form.endDate < form.startDate) return null
  const working = workingDays(form.startDate, form.endDate)
  // When editing, the request's current days are already counted in that year's balance.
  const alreadyCounted = props.request && props.request.startDate.slice(0, 4) === balance.value?.year.toString() ? props.request.workingDays : 0
  const remaining = balance.value ? balance.value.remainingDays + alreadyCounted - working : null
  return { days: calendarDays(form.startDate, form.endDate), working, remaining, year: balance.value?.year }
})

/** Same rules as the server, checked early for a fast answer. The server stays the authority. */
function validate(): boolean {
  const errors: Record<string, string> = {}
  if (!form.startDate) errors.startDate = 'Start date is required.'
  else if (form.startDate < minDate) errors.startDate = 'A vacation cannot start in the past.'
  if (!form.endDate) errors.endDate = 'End date is required.'
  else if (form.startDate && form.endDate < form.startDate) errors.endDate = 'The end date must be on or after the start date.'
  if (form.reason.length > REASON_MAX_LENGTH) errors.reason = `At most ${REASON_MAX_LENGTH} characters.`
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

async function submit() {
  serverError.value = null
  if (!validate()) return
  submitting.value = true
  try {
    const input = { startDate: form.startDate, endDate: form.endDate, reason: form.reason.trim() || null }
    const saved = props.request ? await requestsApi.update(props.request.id, input) : await requestsApi.create(input)
    toast.success(isEdit.value ? 'Request updated' : 'Request submitted', { description: 'A validator has been notified.' })
    emit('saved', saved)
    open.value = false
  } catch (error) {
    const apiError = toApiError(error)
    fieldErrors.value = apiError.fields
    serverError.value = apiError.message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ isEdit ? 'Edit request' : 'New vacation request' }}</DialogTitle>
        <DialogDescription>Only pending requests can be changed. One-day vacations are fine.</DialogDescription>
      </DialogHeader>

      <form id="request-form" class="grid gap-4" novalidate @submit.prevent="submit">
        <div class="grid grid-cols-2 gap-3">
          <div class="grid gap-1.5">
            <Label for="startDate">Start date</Label>
            <Input id="startDate" v-model="form.startDate" type="date" :min="minDate" :aria-invalid="!!fieldErrors.startDate" required />
            <p v-if="fieldErrors.startDate" class="text-xs text-destructive">{{ fieldErrors.startDate }}</p>
          </div>
          <div class="grid gap-1.5">
            <Label for="endDate">End date</Label>
            <Input id="endDate" v-model="form.endDate" type="date" :min="form.startDate || minDate" :aria-invalid="!!fieldErrors.endDate" required />
            <p v-if="fieldErrors.endDate" class="text-xs text-destructive">{{ fieldErrors.endDate }}</p>
          </div>
        </div>

        <div class="grid gap-1.5">
          <Label for="reason">Reason <span class="font-normal text-muted-foreground">(optional)</span></Label>
          <Textarea id="reason" v-model="form.reason" rows="3" :maxlength="REASON_MAX_LENGTH" placeholder="e.g. Family trip" />
          <p v-if="fieldErrors.reason" class="text-xs text-destructive">{{ fieldErrors.reason }}</p>
        </div>

        <div v-if="preview" class="rounded-lg bg-muted px-3 py-2 text-sm">
          <strong class="tabular-nums">{{ preview.working }}</strong> working day(s)
          <span class="text-muted-foreground">({{ preview.days }} calendar day(s))</span>
          <template v-if="preview.remaining !== null">
            ·
            <span :class="preview.remaining < 0 ? 'font-medium text-destructive' : 'text-muted-foreground'">
              {{ preview.remaining < 0 ? `exceeds your ${preview.year} balance by ${-preview.remaining}` : `${preview.remaining} left in ${preview.year} after this` }}
            </span>
          </template>
        </div>

        <Alert v-if="serverError" variant="destructive">
          <AlertDescription>{{ serverError }}</AlertDescription>
        </Alert>
      </form>

      <DialogFooter>
        <Button variant="outline" @click="open = false">Cancel</Button>
        <Button type="submit" form="request-form" :disabled="submitting">
          {{ submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Submit request' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
