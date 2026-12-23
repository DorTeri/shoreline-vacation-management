<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { employeesApi } from '@/api'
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
import { validateEmployeeForm, type EmployeeFormErrors } from '@/lib/validation'
import {
  DEFAULT_ANNUAL_ALLOWANCE,
  ErrorCode,
  FULL_NAME_MAX_LENGTH,
  MAX_ANNUAL_ALLOWANCE,
  PASSWORD_MIN_LENGTH,
  type Employee,
} from '@/types/api'

const props = defineProps<{
  /** Employee to edit; omit to create a new requester. */
  employee?: Employee | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [Employee] }>()

const form = reactive({ fullName: '', email: '', annualAllowance: '' as string | number, password: '' })
const fieldErrors = ref<EmployeeFormErrors>({})
const serverError = ref<string | null>(null)
const submitting = ref(false)
const isNew = computed(() => !props.employee)

function resetForm() {
  form.fullName = props.employee?.fullName ?? ''
  form.email = props.employee?.email ?? ''
  form.annualAllowance = props.employee?.annualAllowance ?? DEFAULT_ANNUAL_ALLOWANCE
  form.password = ''
  fieldErrors.value = {}
  serverError.value = null
}

watch(open, (isOpen) => isOpen && resetForm(), { immediate: true })

// Correcting a field clears its error; any change makes the server's last answer stale.
for (const field of ['fullName', 'email', 'annualAllowance', 'password'] as const) {
  watch(
    () => form[field],
    () => {
      serverError.value = null
      if (!fieldErrors.value[field]) return
      const next = { ...fieldErrors.value }
      delete next[field]
      fieldErrors.value = next
    },
  )
}

async function submit() {
  serverError.value = null
  fieldErrors.value = validateEmployeeForm(form, { isNew: isNew.value })
  if (Object.keys(fieldErrors.value).length) return

  submitting.value = true
  const input = {
    fullName: form.fullName.trim(),
    email: form.email.trim(),
    annualAllowance: Number(form.annualAllowance),
  }
  try {
    const saved = props.employee
      ? await employeesApi.update(props.employee.id, input)
      : await employeesApi.create({ ...input, password: form.password })
    toast.success(isNew.value ? `${saved.fullName} can now sign in` : 'Employee updated')
    emit('saved', saved)
    open.value = false
  } catch (error) {
    const apiError = toApiError(error)
    // Rule errors that belong to one field are shown under it; anything else above the buttons.
    if (apiError.code === ErrorCode.EMAIL_TAKEN) fieldErrors.value = { email: apiError.message }
    else if (apiError.code === ErrorCode.ALLOWANCE_BELOW_RESERVED)
      fieldErrors.value = { annualAllowance: apiError.message }
    else {
      fieldErrors.value = apiError.fields
      serverError.value = apiError.message
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ isNew ? 'New employee' : 'Edit employee' }}</DialogTitle>
        <DialogDescription>
          {{
            isNew
              ? 'Creates a requester account. Share the initial password with the employee.'
              : 'The allowance applies to every year and must cover days already reserved this year and later.'
          }}
        </DialogDescription>
      </DialogHeader>

      <form id="employee-form" class="grid gap-4" novalidate @submit.prevent="submit">
        <div class="grid gap-1.5">
          <Label for="employee-name">Full name</Label>
          <Input
            id="employee-name"
            v-model="form.fullName"
            autocomplete="off"
            :maxlength="FULL_NAME_MAX_LENGTH"
            :aria-invalid="!!fieldErrors.fullName"
          />
          <p v-if="fieldErrors.fullName" class="text-xs text-destructive">{{ fieldErrors.fullName }}</p>
        </div>

        <div class="grid gap-1.5">
          <Label for="employee-email">Email</Label>
          <Input
            id="employee-email"
            v-model="form.email"
            type="email"
            autocomplete="off"
            :aria-invalid="!!fieldErrors.email"
          />
          <p v-if="fieldErrors.email" class="text-xs text-destructive">{{ fieldErrors.email }}</p>
        </div>

        <div class="grid gap-1.5">
          <Label for="employee-allowance"
            >Annual allowance <span class="font-normal text-muted-foreground">(working days)</span></Label
          >
          <Input
            id="employee-allowance"
            v-model="form.annualAllowance"
            type="number"
            inputmode="numeric"
            min="0"
            :max="MAX_ANNUAL_ALLOWANCE"
            step="1"
            class="w-32"
            :aria-invalid="!!fieldErrors.annualAllowance"
          />
          <p v-if="fieldErrors.annualAllowance" class="text-xs text-destructive">{{ fieldErrors.annualAllowance }}</p>
        </div>

        <div v-if="isNew" class="grid gap-1.5">
          <Label for="employee-password">Initial password</Label>
          <Input
            id="employee-password"
            v-model="form.password"
            type="password"
            autocomplete="new-password"
            :aria-invalid="!!fieldErrors.password"
          />
          <p v-if="fieldErrors.password" class="text-xs text-destructive">{{ fieldErrors.password }}</p>
          <p v-else class="text-xs text-muted-foreground">At least {{ PASSWORD_MIN_LENGTH }} characters.</p>
        </div>

        <Alert v-if="serverError" variant="destructive">
          <AlertDescription>{{ serverError }}</AlertDescription>
        </Alert>
      </form>

      <DialogFooter>
        <Button variant="outline" @click="open = false">Cancel</Button>
        <Button type="submit" form="employee-form" :disabled="submitting">
          {{ submitting ? 'Saving…' : isNew ? 'Create employee' : 'Save changes' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
