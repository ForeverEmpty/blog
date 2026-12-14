<script setup lang="ts">
withDefaults(defineProps<{
  href: string
  variant?: 'text' | 'outline' | 'solid' | 'icon' | 'tile'
  size?: 'xs' | 'sm' | 'md' | 'lg'
  ariaLabel?: string
  active?: boolean
}>(), {
  variant: 'outline',
  size: 'md',
  active: false
})
</script>

<template>
  <AppButton
    :href="href"
    :variant="variant"
    :size="size"
    :active="active"
    :aria-label="ariaLabel"
    :class="{ 'justify-self-start': variant === 'text' }"
  >
    <slot />
  </AppButton>
</template>
