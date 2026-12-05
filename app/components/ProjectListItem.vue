<script setup lang="ts">
import type { ProjectListEntry } from '~/types/project'

const props = withDefaults(defineProps<{
  project: ProjectListEntry
  position: number
  compact?: boolean
  highlightTerms?: string[]
}>(), {
  compact: false,
  highlightTerms: () => []
})

const emit = defineEmits<{
  filter: [key: 'status' | 'category' | 'tag', value: string]
}>()

const tags = computed(() => props.compact ? props.project.tags.slice(0, 3) : props.project.tags)
const metadata = computed(() => [
  { key: 'status' as const, value: props.project.status },
  { key: 'category' as const, value: props.project.category }
])
const tagClass = 'border border-line px-(--space-1) py-1 text-[12px] font-bold leading-none text-muted transition-colors duration-200 group-hover:border-paper group-hover:text-paper group-focus-within:border-paper group-focus-within:text-paper'
</script>

<template>
  <article
    class="group relative grid grid-cols-[72px_minmax(0,1fr)_minmax(180px,260px)] items-center gap-(--space-4) overflow-hidden border-b border-line px-(--space-2) py-(--space-4) text-ink before:absolute before:inset-0 before:z-0 before:origin-left before:scale-x-0 before:bg-ink before:transition-transform before:duration-420 before:ease-[cubic-bezier(.2,.8,.2,1)] hover:text-paper hover:before:scale-x-100 focus-within:text-paper focus-within:before:scale-x-100 max-[900px]:grid-cols-[56px_minmax(0,1fr)] max-[900px]:items-start max-[520px]:grid-cols-1"
    :class="compact ? 'min-h-50' : 'min-h-58'"
  >
    <span class="relative z-1 font-display text-[28px] text-quiet transition-colors duration-200 group-hover:text-paper group-focus-within:text-paper">
      {{ String(position).padStart(2, "0") }}
    </span>

    <div class="relative z-1 grid min-w-0 gap-(--space-2)">
      <div class="flex flex-wrap items-center gap-x-(--space-2) gap-y-(--space-1)">
        <template v-for="item in metadata" :key="item.key">
          <p v-if="compact" class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted transition-colors duration-200 group-hover:text-paper group-focus-within:text-paper">
            {{ item.value }}
          </p>
          <button
            v-else
            type="button"
            class="m-0 text-left text-[13px] font-bold uppercase tracking-normal text-muted transition-colors duration-200 hover:underline group-hover:text-paper group-focus-within:text-paper"
            @click="emit('filter', item.key, item.value)"
          >
            <AppSearchHighlight :text="item.value" :terms="highlightTerms" />
          </button>
        </template>
      </div>

      <component
        :is="compact ? 'h3' : 'h2'"
        class="m-0 min-w-0 truncate font-display font-normal leading-[0.95] tracking-normal"
        :class="compact
          ? 'text-[72px] max-[1100px]:text-[56px] max-[520px]:text-[40px]'
          : 'text-[88px] max-[1100px]:text-[64px] max-[520px]:text-[44px]'"
      >
        <a
          class="block truncate focus-visible:outline-none"
          :href="project.launchUrl"
          target="_blank"
          rel="noreferrer"
        >
          <AppSearchHighlight :text="project.name" :terms="highlightTerms" />
        </a>
      </component>

      <p
        class="m-0 text-lg leading-[1.55] text-muted text-pretty transition-colors duration-200 group-hover:text-paper group-focus-within:text-paper"
        :class="compact ? 'max-w-180' : 'max-w-190'"
        :data-nosnippet="compact ? undefined : ''"
      >
        <AppSearchHighlight :text="project.description" :terms="highlightTerms" />
      </p>

      <ul
        class="m-0 flex list-none flex-wrap gap-(--space-1) p-0"
        aria-label="项目标签"
      >
        <li
          v-for="tag in tags"
          :key="tag"
          :class="compact ? tagClass : undefined"
        >
          <button
            v-if="!compact"
            type="button"
            class="hover:bg-paper hover:text-ink"
            :class="tagClass"
            @click="emit('filter', 'tag', tag)"
          >
            <AppSearchHighlight :text="tag" :terms="highlightTerms" />
          </button>
          <template v-else>{{ tag }}</template>
        </li>
      </ul>
    </div>

    <div class="relative z-1 grid gap-(--space-1) justify-self-stretch max-[900px]:col-start-2 max-[900px]:grid-cols-2 max-[520px]:col-start-auto max-[520px]:grid-cols-1">
      <a
        class="inline-flex min-h-11 items-center justify-center gap-2 rounded-token border border-line bg-paper px-(--space-2) text-sm font-bold tracking-normal text-ink! transition-[background-color,border-color,color,box-shadow,transform] duration-200 hover:border-paper hover:bg-paper hover:text-ink! focus-visible:border-paper focus-visible:bg-paper focus-visible:text-ink! focus-visible:outline-none active:scale-[0.98]"
        :href="project.launchUrl"
        target="_blank"
        rel="noreferrer"
      >
        <Icon
          name="lucide:external-link"
          mode="svg"
          class="h-4 w-4"
          aria-hidden="true"
        />
        访问项目
      </a>
      <a
        class="inline-flex min-h-11 items-center justify-center gap-2 rounded-token border border-line bg-transparent px-(--space-2) text-sm font-bold tracking-normal text-ink! transition-[background-color,border-color,color,box-shadow,transform] duration-200 hover:border-paper hover:bg-paper hover:text-ink! focus-visible:border-paper focus-visible:bg-paper focus-visible:text-ink! focus-visible:outline-none active:scale-[0.98] group-hover:text-paper! group-focus-within:text-paper!"
        :href="project.sourceUrl"
        target="_blank"
        rel="noreferrer"
      >
        <Icon
          name="lucide:github"
          mode="svg"
          class="h-4 w-4"
          aria-hidden="true"
        />
        源码仓库
      </a>
    </div>
  </article>
</template>
