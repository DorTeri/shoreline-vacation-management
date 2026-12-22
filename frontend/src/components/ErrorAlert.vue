<script setup lang="ts">
import { CircleAlert, RotateCw } from '@lucide/vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

/** A failed load, with a way to try again. */
defineProps<{ message: string; title?: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <Alert variant="destructive">
    <CircleAlert />
    <AlertTitle>{{ title ?? 'Could not load the data' }}</AlertTitle>
    <AlertDescription class="flex flex-wrap items-center justify-between gap-2">
      <span>{{ message }}</span>
      <Button size="xs" variant="outline" @click="$emit('retry')"><RotateCw /> Retry</Button>
    </AlertDescription>
  </Alert>
</template>
