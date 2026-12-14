<script setup lang="ts">
import { NuxtLink } from '#components'

const props = withDefaults(defineProps<{
  type?: 'button' | 'submit' | 'reset'
  href?: string
  variant?: 'text' | 'outline' | 'solid' | 'icon' | 'control' | 'tile'
  size?: 'xs' | 'sm' | 'md' | 'lg'
  block?: boolean
  loading?: boolean
  disabled?: boolean
  active?: boolean
  ariaLabel?: string
}>(), {
  type: 'button',
  variant: 'outline',
  size: 'md',
  block: false,
  loading: false,
  disabled: false,
  active: false
})

const isDisabled = computed(() => props.disabled || props.loading)
const element = computed(() => {
  if (props.href === undefined) return 'button'

  return !isDisabled.value &&
    props.href.startsWith('/') &&
    !props.href.startsWith('//') &&
    !/\/[^/?#]+\.[^/?#]+(?:[?#].*)?$/.test(props.href)
    ? NuxtLink
    : 'a'
})
const elementProps = computed(() => {
  if (props.href !== undefined) {
    if (isDisabled.value) return { 'aria-disabled': 'true', tabindex: -1 }
    const current = props.active ? 'page' : undefined
    return element.value === NuxtLink
      ? { to: props.href, 'aria-current': current }
      : { href: props.href, 'aria-current': current }
  }

  return { type: props.type, disabled: isDisabled.value }
})
</script>

<template>
  <component
    :is="element"
    v-bind="elementProps"
    class="app-button"
    :class="{ 'w-full': block }"
    :data-variant="props.variant"
    :data-size="props.size"
    :data-active="props.active ? '' : undefined"
    :aria-label="props.ariaLabel"
    :aria-busy="props.loading ? 'true' : undefined"
  >
    <Icon
      v-if="props.loading"
      name="lucide:loader-circle"
      mode="svg"
      class="h-4 w-4 animate-spin"
      aria-hidden="true"
    />
    <slot />
  </component>
</template>
