<script setup lang="ts">
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import 'vue-sonner/style.css'
</script>

<template>
  <!-- One provider for every tooltip in the app (shared delay, one tooltip open at a time). -->
  <TooltipProvider>
    <RouterView />
  </TooltipProvider>
  <Toaster rich-colors position="top-right" />
</template>
