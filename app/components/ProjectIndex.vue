<script setup lang="ts">
import HomeIndexSection from './HomeIndexSection.vue'
import ProjectListItem from './ProjectListItem.vue'
import type { ProjectListEntry } from '~/types/project'

withDefaults(defineProps<{
  words: string[]
  title: string
  description: string
  projects?: ProjectListEntry[]
}>(), {
  projects: () => []
})
</script>

<template>
  <HomeIndexSection kind="projects" :words="words" :title="title" :description="description" :has-items="projects.length > 0">
    <div class="grid border-t border-line px-(--space-2)" aria-label="首页项目列表">
      <ProjectListItem
        v-for="(project, index) in projects"
        :key="project.name"
        :project="project"
        :position="index + 1"
        compact
      />
    </div>
  </HomeIndexSection>
</template>
