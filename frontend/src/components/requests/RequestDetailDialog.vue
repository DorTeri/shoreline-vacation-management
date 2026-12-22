<script setup lang="ts">
import { ref } from 'vue'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { VacationRequest, VacationRequestDetail } from '@/types/api'
import RequestDetail from './RequestDetail.vue'

/** Request details + history timeline in a dialog; validators can review a pending request from here. */
defineProps<{ requestId: string | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ changed: [VacationRequest] }>()

const loaded = ref<VacationRequestDetail | null>(null)
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Vacation request</DialogTitle>
        <DialogDescription>{{
          loaded && loaded.id === requestId ? `${loaded.user?.fullName} · ${loaded.user?.email}` : 'Loading…'
        }}</DialogDescription>
      </DialogHeader>
      <RequestDetail
        :request-id="requestId"
        :active="open"
        @loaded="loaded = $event"
        @changed="emit('changed', $event)"
      />
    </DialogContent>
  </Dialog>
</template>
