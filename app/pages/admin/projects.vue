<script setup lang="ts">
import AdminProjectsPanel from '~/components/admin/AdminProjectsPanel.vue'
import { useAdminProjects } from '~/composables/admin/useAdminProjects'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'

defineOptions({ name: 'AdminProjectsPage' })

const page = useAdminPageContext()
const { saving, exportBackup } = page
const {
  projectInspecting,
  projectInspectingIds,
  managedProjects,
  selectedProjectId,
  projectName,
  projectDescription,
  projectStatus,
  projectCategory,
  projectSourceUrl,
  projectLaunchUrl,
  projectTags,
  projectFeatured,
  projectHidden,
  projectOrder,
  projectCoverUrl,
  projectSearchQuery,
  projectStatusFilter,
  projectCategoryFilter,
  projectVisibilityFilter,
  projectFeaturedFilter,
  projectStats,
  projectStatuses,
  projectCategories,
  filteredManagedProjects,
  refreshProjectsContent,
  selectProject,
  createProject,
  saveProject,
  toggleProjectFeatured,
  toggleProjectHidden,
  inspectProject,
  inspectProjects,
  moveProject,
  deleteProject
} = useAdminProjects(page)

useAdminPageLoad('projects', refreshProjectsContent)
</script>

<template>
  <AdminProjectsPanel
    v-model:project-search-query="projectSearchQuery"
    v-model:project-status-filter="projectStatusFilter"
    v-model:project-category-filter="projectCategoryFilter"
    v-model:project-visibility-filter="projectVisibilityFilter"
    v-model:project-featured-filter="projectFeaturedFilter"
    v-model:project-name="projectName"
    v-model:project-description="projectDescription"
    v-model:project-status="projectStatus"
    v-model:project-category="projectCategory"
    v-model:project-source-url="projectSourceUrl"
    v-model:project-launch-url="projectLaunchUrl"
    v-model:project-tags="projectTags"
    v-model:project-featured="projectFeatured"
    v-model:project-hidden="projectHidden"
    v-model:project-order="projectOrder"
    v-model:project-cover-url="projectCoverUrl"
    :projects="filteredManagedProjects"
    :all-projects="managedProjects"
    :project-stats="projectStats"
    :project-statuses="projectStatuses"
    :project-categories="projectCategories"
    :selected-project-id="selectedProjectId"
    :saving="saving"
    :inspecting="projectInspecting"
    :inspecting-project-ids="projectInspectingIds"
    @create-project="createProject"
    @select-project="selectProject"
    @save-project="saveProject"
    @toggle-project-featured="toggleProjectFeatured"
    @toggle-project-hidden="toggleProjectHidden"
    @inspect-project="inspectProject"
    @inspect-projects="inspectProjects"
    @move-project="moveProject"
    @delete-project="deleteProject"
    @export-backup="exportBackup('projects')"
  />
</template>
