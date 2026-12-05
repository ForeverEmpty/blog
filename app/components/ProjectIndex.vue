<script setup lang="ts">
import ProjectListItem from './ProjectListItem.vue'
import type { ProjectListEntry } from '~/types/project'

defineProps<{
  words: string[]
  title: string
  description: string
  projects?: ProjectListEntry[]
}>()
</script>

<template>
  <section
    id="project-index"
    class="grid grid-cols-[minmax(112px,16vw)_minmax(0,1fr)] border-t border-line bg-paper max-[760px]:grid-cols-1"
    aria-labelledby="project-index-title"
  >
    <aside
      class="min-h-150 border-r border-line px-(--space-3) py-(--space-6) text-muted max-[760px]:flex max-[760px]:min-h-0 max-[760px]:justify-between max-[760px]:gap-(--space-3) max-[760px]:border-r-0 max-[760px]:border-b max-[760px]:px-(--space-2) max-[760px]:py-(--space-3)"
      aria-label="项目索引"
    >
      <span class="sticky top-32 mb-(--space-4) block text-[13px] font-bold uppercase tracking-normal max-[760px]:static">
        Projects
      </span>
      <ol
        class="sticky top-46 m-0 grid list-none gap-(--space-2) p-0 font-display text-[44px] leading-none max-[760px]:static max-[760px]:flex max-[760px]:flex-wrap max-[760px]:justify-end max-[760px]:text-2xl"
      >
        <li v-for="word in words" :key="word">{{ word }}</li>
      </ol>
    </aside>

    <div class="px-[clamp(var(--space-3),6vw,var(--space-12))] py-(--space-8) max-[760px]:px-(--space-2) max-[760px]:py-(--space-6)">
      <div class="mb-(--space-8) grid max-w-230 gap-(--space-2)">
        <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted">Project Index</p>
        <h2
          id="project-index-title"
          class="m-0 font-display text-[88px] font-normal leading-[0.95] tracking-normal text-pretty max-[1100px]:text-[64px] max-[520px]:text-[40px]"
        >
          {{ title }}
        </h2>
        <p class="m-0 max-w-180 text-[22px] leading-[1.55] text-muted text-pretty max-[520px]:text-lg">
          {{ description }}
        </p>
      </div>

      <div
        v-if="projects && projects.length > 0"
        class="grid border-t border-line px-(--space-2)"
        aria-label="首页项目列表"
      >
        <ProjectListItem
          v-for="(project, index) in projects"
          :key="project.name"
          :project="project"
          :position="index + 1"
          compact
        />
      </div>

      <div
        v-else
        class="grid border-t border-line px-(--space-2)"
        aria-label="首页项目空状态"
      >
        <div class="grid min-h-38 items-center border-b border-line py-(--space-4)">
          <p class="m-0 max-w-170 text-lg leading-[1.6] text-muted text-pretty">
            项目正在整理中。
          </p>
        </div>
      </div>

    </div>
  </section>
</template>
