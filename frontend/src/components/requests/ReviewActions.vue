<script setup lang="ts">
import { Check, X } from '@lucide/vue'
import { ref, useId } from 'vue'
import { toast } from 'vue-sonner'
import { requestsApi } from '@/api'
import { toApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { reviewCommentError } from '@/lib/validation'
import { useSummaryStore } from '@/stores/summary'
import { COMMENT_MAX_LENGTH, ErrorCode, type ReviewDecision, type VacationRequest } from '@/types/api'

/** Approve / reject a pending request. Used in the review page and directly in the calendar. */
const props = defineProps<{ requestId: string; employee?: string }>()
/** `outdated`: someone else decided first (409 NOT_PENDING); the parent reloads to show the real status. */
const emit = defineEmits<{ reviewed: [VacationRequest]; outdated: [] }>()

const commentId = useId()
const comment = ref('')
const error = ref<string | null>(null)
const busy = ref<ReviewDecision | null>(null)
const summary = useSummaryStore()

async function review(decision: ReviewDecision) {
  error.value = reviewCommentError(decision, comment.value) ?? null
  if (error.value) return
  busy.value = decision
  try {
    const result =
      decision === 'approve'
        ? await requestsApi.approve(props.requestId, comment.value.trim() || undefined)
        : await requestsApi.reject(props.requestId, comment.value.trim())
    toast.success(decision === 'approve' ? 'Request approved' : 'Request rejected', {
      description: props.employee ? `${props.employee} has been notified.` : undefined,
    })
    comment.value = ''
    void summary.refresh()
    emit('reviewed', result)
  } catch (e) {
    const apiError = toApiError(e)
    error.value = apiError.message
    if (apiError.code === ErrorCode.NOT_PENDING) {
      // The parent refreshes and these buttons go away with the stale status, so the message stays in a toast too.
      toast.warning(apiError.message)
      void summary.refresh()
      emit('outdated')
    }
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div class="grid gap-2 rounded-xl border bg-muted/40 p-3">
    <Label :for="commentId">Comment <span class="font-normal text-muted-foreground">(required to reject)</span></Label>
    <Textarea
      :id="commentId"
      v-model="comment"
      rows="2"
      :maxlength="COMMENT_MAX_LENGTH"
      placeholder="Add a note for the employee"
      :aria-invalid="!!error"
    />
    <p v-if="error" class="text-xs text-destructive" role="alert">{{ error }}</p>
    <div class="flex gap-2">
      <Button
        variant="outline"
        class="flex-1 border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
        :disabled="!!busy"
        @click="review('reject')"
      >
        <X /> {{ busy === 'reject' ? 'Rejecting…' : 'Reject' }}
      </Button>
      <Button class="flex-[2]" :disabled="!!busy" @click="review('approve')">
        <Check /> {{ busy === 'approve' ? 'Approving…' : 'Approve' }}
      </Button>
    </div>
  </div>
</template>
