<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from 'reka-ui'
import type { TooltipContentProps } from 'reka-ui'
import { dialogPortalKey } from '~/utils/dialogPortal'

const props = withDefaults(defineProps<{
  text?: string
  side?: TooltipContentProps['side']
  align?: TooltipContentProps['align']
  delay?: number
}>(), { side: 'bottom', align: 'start', delay: 150 })

const label = computed(() => props.text?.trim())
const dialogPortal = inject(dialogPortalKey, null)
</script>

<template>
  <TooltipProvider v-if="label || $slots.content" :delay-duration="delay">
    <TooltipRoot>
      <TooltipTrigger as-child>
        <slot />
      </TooltipTrigger>
      <TooltipPortal :to="dialogPortal || undefined">
        <TooltipContent
          :side="side"
          :align="align"
          :side-offset="6"
          :collision-padding="8"
          hide-when-detached
          class="app-tooltip z-60 overflow-y-auto border border-line bg-ink px-3 py-2 text-sm leading-relaxed text-paper wrap-anywhere"
        >
          <slot name="content">{{ label }}</slot>
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
  <slot v-else />
</template>

<style scoped>
.app-tooltip {
  max-width: min(18rem, var(--reka-tooltip-content-available-width, calc(100vw - 1rem)));
  max-height: min(15rem, var(--reka-tooltip-content-available-height, calc(100dvh - 1rem)));
}
</style>
