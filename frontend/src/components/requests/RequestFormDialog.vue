<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { requestsApi, usersApi } from '@/api'
import { toApiError } from '@/api/http'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAsyncData } from '@/composables/useAsyncData'
import { calendarDays, isValidDate, MAX_DATE, today, workingDays } from '@/lib/dates'
import { plural } from '@/lib/plural'
import { validateRequestForm, type RequestFormErrors } from '@/lib/validation'
import { REASON_MAX_LENGTH, type VacationRequest } from '@/types/api'

const props = defineProps<{
  /** Request to edit; omit to create. */
  request?: VacationRequest | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [VacationRequest] }>()

const form = reactive({ startDate: '', endDate: '', reason: '' })
const fieldErrors = ref<RequestFormErrors>({})
const serverError = ref<string | null>(null)
const submitting = ref(false)
/** Earliest start date; computed each time the form opens, so a tab left open overnight is not a day behind. */
const minDate = ref(today())
const isEdit = computed(() => !!props.request)

/** Fills the form from the request being edited, or empties it for a new one. */
function resetForm() {
  minDate.value = today()
  form.startDate = props.request?.startDate ?? ''
  form.endDate = props.request?.endDate ?? ''
  form.reason = props.request?.reason ?? ''
  fieldErrors.value = {}
  serverError.value = null
}

watch(open, (isOpen) => isOpen && resetForm())

// Balance of the year the vacation starts in (a request in January is checked against next year's allowance).
// It only feeds the preview line, so a failure just hides the "days left" part.
const balanceYear = computed(() => (isValidDate(form.startDate) ? Number(form.startDate.slice(0, 4)) : null))
const { data: balance, reload: reloadBalance } = useAsyncData(() =>
  balanceYear.value ? usersApi.myBalance(balanceYear.value) : Promise.resolve(null),
)
watch([open, balanceYear], ([isOpen, year]) => {
  balance.value = null
  if (isOpen && year) void reloadBalance()
})

// Keep the end date sensible when the start date moves past it.
watch(
  () => form.startDate,
  (start) => {
    if (start && (!form.endDate || form.endDate < start)) form.endDate = start
  },
)

const preview = computed(() => {
  if (!isValidDate(form.startDate) || !isValidDate(form.endDate) || form.endDate < form.startDate) return null
  const working = workingDays(form.startDate, form.endDate)
  // When editing, the request's current days are already counted in that year's balance.
  const alreadyCounted =
    props.request && props.request.startDate.slice(0, 4) === balance.value?.year.toString()
      ? props.request.workingDays
      : 0
  const remaining = balance.value ? balance.value.remainingDays + alreadyCounted - working : null
  return { days: calendarDays(form.startDate, form.endDate), working, remaining, year: balance.value?.year }
})

async function submit() {
  serverError.value = null
  fieldErrors.value = validateRequestForm(form, minDate.value)
  if (Object.keys(fieldErrors.value).length) return
  submitting.value = true
  try {
    const input = { startDate: form.startDate, endDate: form.endDate, reason: form.reason.trim() || null }
    const saved = props.request ? await requestsApi.update(props.request.id, input) : await requestsApi.create(input)
    toast.success(isEdit.value ? 'Request updated' : 'Request submitted', {
      description: 'A validator has been notified.',
    })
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
            <Input
              id="startDate"
              v-model="form.startDate"
              type="date"
              :min="minDate"
              :max="MAX_DATE"
              :aria-invalid="!!fieldErrors.startDate"
              required
            />
            <p v-if="fieldErrors.startDate" class="text-xs text-destructive">{{ fieldErrors.startDate }}</p>
          </div>
          <div class="grid gap-1.5">
            <Label for="endDate">End date</Label>
            <Input
              id="endDate"
              v-model="form.endDate"
              type="date"
              :min="form.startDate || minDate"
              :max="MAX_DATE"
              :aria-invalid="!!fieldErrors.endDate"
              required
            />
            <p v-if="fieldErrors.endDate" class="text-xs text-destructive">{{ fieldErrors.endDate }}</p>
          </div>
        </div>

        <div class="grid gap-1.5">
          <Label for="reason">Reason <span class="font-normal text-muted-foreground">(optional)</span></Label>
          <Textarea
            id="reason"
            v-model="form.reason"
            rows="3"
            :maxlength="REASON_MAX_LENGTH"
            placeholder="e.g. Family trip"
          />
          <p v-if="fieldErrors.reason" class="text-xs text-destructive">{{ fieldErrors.reason }}</p>
        </div>

        <dl v-if="preview" class="grid grid-cols-2 gap-3 rounded-lg bg-muted px-3 py-2.5 text-sm" aria-live="polite">
          <div>
            <dt class="text-xs text-muted-foreground">Vacation days</dt>
            <dd class="font-semibold tabular-nums">
              {{ preview.working }}
              <span class="text-xs font-normal text-muted-foreground">
                of {{ plural(preview.days, 'calendar day') }}
              </span>
            </dd>
          </div>
          <div v-if="preview.remaining !== null">
            <template v-if="preview.remaining < 0">
              <dt class="text-xs text-destructive">Over your {{ preview.year }} balance by</dt>
              <dd class="font-semibold text-destructive tabular-nums">{{ plural(-preview.remaining, 'day') }}</dd>
            </template>
            <template v-else>
              <dt class="text-xs text-muted-foreground">Left in {{ preview.year }} after this</dt>
              <dd class="font-semibold tabular-nums">{{ plural(preview.remaining, 'day') }}</dd>
            </template>
          </div>
        </dl>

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
