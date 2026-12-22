<script setup lang="ts">
/** Title, one line of context, and the page's main actions on the right. */
defineProps<{ title: string; description?: string; eyebrow?: string }>()
</script>

<template>
  <div class="flex flex-wrap items-end justify-between gap-4">
    <div class="min-w-0">
      <p v-if="eyebrow" class="mb-1 text-sm text-muted-foreground">{{ eyebrow }}</p>
      <h1 class="text-2xl font-bold tracking-tight sm:text-[28px]">{{ title }}</h1>
      <p v-if="description" class="mt-1 text-sm text-muted-foreground">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-2"><slot /></div>
  </div>
</template>
