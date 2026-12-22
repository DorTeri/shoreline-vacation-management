<script setup lang="ts">
/** The Shoreline logo: a sun on the horizon, with the wordmark unless `iconOnly`. */
withDefaults(defineProps<{ iconOnly?: boolean; inverted?: boolean }>(), { iconOnly: false, inverted: false })
</script>

<template>
  <span class="inline-flex items-center gap-2.5 font-extrabold tracking-tight">
    <span
      :class="[
        'flex size-8 shrink-0 items-center justify-center rounded-lg',
        inverted ? 'bg-white/15 ring-1 ring-white/30' : 'bg-gradient-to-br from-teal-600 to-teal-800 shadow-sm',
      ]"
    >
      <svg viewBox="0 0 24 24" class="size-[18px]" fill="none" stroke-linecap="round" aria-hidden="true">
        <circle cx="12" cy="13.5" r="4" fill="#fde68a" stroke="none" />
        <path d="M2 18h20M5.5 21h13" stroke="#ccfbf1" stroke-width="2" />
        <path d="M12 3.5v2.5M5 6.5l1.6 1.6M19 6.5l-1.6 1.6" stroke="#fde68a" stroke-width="2" />
      </svg>
    </span>
    <span v-if="!iconOnly" :class="['text-lg', inverted ? 'text-white' : 'text-foreground']">Shoreline</span>
  </span>
</template>
