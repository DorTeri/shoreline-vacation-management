<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Landmark } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { requestsApi } from '@/api'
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
import { formatDayMonth, isValidDate, MAX_DATE, today } from '@/lib/dates'
import { plural } from '@/lib/plural'
import { cn } from '@/lib/utils'
import { validateRequestForm, type RequestFormErrors } from '@/lib/validation'
import { REASON_MAX_LENGTH, type VacationDaysPreview, type VacationRequest } from '@/types/api'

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

// Correcting the input clears what was said about it: the dates are checked together, so changing either clears
// both, and any change makes the server's last answer (overlap, balance, ...) stale.
function clearErrors(...fields: (keyof RequestFormErrors)[]) {
  serverError.value = null
  if (!fields.some((field) => fieldErrors.value[field])) return
  const next = { ...fieldErrors.value }
  for (const field of fields) delete next[field]
  fieldErrors.value = next
}
watch([() => form.startDate, () => form.endDate], () => clearErrors('startDate', 'endDate'))
watch(
  () => form.reason,
  () => clearErrors('reason'),
)

// Keep the end date sensible when the start date moves past it.
watch(
  () => form.startDate,
  (start) => {
    if (start && (!form.endDate || form.endDate < start)) form.endDate = start
  },
)

// The breakdown (weekends, public holidays, days deducted, what is left) comes from the server, which counts
// exactly as it will on submit: the browser does not know the holidays and never guesses them.
const preview = ref<VacationDaysPreview | null>(null)
const previewError = ref<string | null>(null)
const previewLoading = ref(false)
const range = computed(() =>
  open.value && isValidDate(form.startDate) && isValidDate(form.endDate) && form.endDate >= form.startDate
    ? { startDate: form.startDate, endDate: form.endDate }
    : null,
)
let previewTimer: ReturnType<typeof setTimeout> | undefined
let previewSeq = 0

async function loadPreview() {
  const current = range.value
  const seq = ++previewSeq
  if (!current) return
  previewLoading.value = true
  previewError.value = null
  try {
    const result = await requestsApi.preview(current.startDate, current.endDate, props.request?.id)
    if (seq === previewSeq) preview.value = result
  } catch (error) {
    if (seq !== previewSeq) return
    preview.value = null
    previewError.value = toApiError(error).message
  } finally {
    if (seq === previewSeq) previewLoading.value = false
  }
}

watch(range, (current, previous) => {
  clearTimeout(previewTimer)
  if (!current) {
    previewSeq++ // ignore an answer still on its way
    preview.value = null
    previewError.value = null
    previewLoading.value = false
    return
  }
  if (current.startDate === previous?.startDate && current.endDate === previous?.endDate) return
  // Typing a date fires on every keystroke: wait until it settles.
  previewTimer = setTimeout(loadPreview, 250)
})
onBeforeUnmount(() => clearTimeout(previewTimer))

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

        <section
          v-if="range"
          class="rounded-lg bg-muted px-3 py-2.5 text-sm"
          aria-live="polite"
          aria-label="Vacation days"
          data-testid="days-breakdown"
        >
          <p v-if="previewError" class="flex flex-wrap items-center gap-x-2 text-destructive" role="alert">
            Couldn't count the vacation days: {{ previewError }}
            <button type="button" class="font-medium underline underline-offset-2" @click="loadPreview">
              Try again
            </button>
          </p>
          <p v-else-if="!preview" class="text-muted-foreground">Counting vacation days…</p>
          <template v-else>
            <dl :class="cn('grid grid-cols-[1fr_auto] gap-x-4 gap-y-1', previewLoading && 'opacity-60')">
              <dt class="text-muted-foreground">Calendar days</dt>
              <dd class="text-right tabular-nums">{{ preview.calendarDays }}</dd>
              <dt class="text-muted-foreground">Weekend days</dt>
              <dd class="text-right tabular-nums">{{ preview.weekendDays }}</dd>
              <dt class="text-muted-foreground">Public holidays on weekdays</dt>
              <dd class="text-right tabular-nums">{{ preview.holidays.length }}</dd>
              <template v-if="preview.holidays.length">
                <dd class="col-span-2 -mt-0.5 mb-1 space-y-0.5 text-xs text-violet-800" data-testid="preview-holidays">
                  <span v-for="h in preview.holidays" :key="h.date" class="flex items-center gap-1.5">
                    <Landmark class="size-3 shrink-0" aria-hidden="true" />{{ h.name }} ·
                    {{ formatDayMonth(h.date) }}
                  </span>
                </dd>
              </template>
              <dt class="border-t pt-1 font-medium">Deducted from your allowance</dt>
              <dd class="border-t pt-1 text-right font-semibold tabular-nums" data-testid="deducted-days">
                {{ plural(preview.deductedDays, 'day') }}
              </dd>
              <template v-for="y in preview.years" :key="y.year">
                <template v-if="y.remainingAfter < 0">
                  <dt class="text-destructive">Over your {{ y.year }} allowance by</dt>
                  <dd class="text-right font-semibold text-destructive tabular-nums">
                    {{ plural(-y.remainingAfter, 'day') }}
                  </dd>
                </template>
                <template v-else>
                  <dt class="text-muted-foreground">
                    Left in {{ y.year }} after this<span v-if="preview.years.length > 1">
                      ({{ y.deductedDays }} counted in {{ y.year }})</span
                    >
                  </dt>
                  <dd class="text-right font-semibold tabular-nums">{{ plural(y.remainingAfter, 'day') }}</dd>
                </template>
              </template>
            </dl>
          </template>
        </section>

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
