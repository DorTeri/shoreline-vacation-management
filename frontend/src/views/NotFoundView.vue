<script setup lang="ts">
import { Button } from '@/components/ui/button'
</script>

<template>
  <div class="flex flex-col items-center gap-3 py-24 text-center">
    <p class="text-5xl font-semibold">404</p>
    <p class="text-muted-foreground">This page does not exist.</p>
    <Button as-child><RouterLink to="/">Back home</RouterLink></Button>
  </div>
</template>
