<script setup lang="ts">
import AdminArticlesPanel from '~/components/admin/AdminArticlesPanel.vue'
import { useAdminArticles } from '~/composables/admin/useAdminArticles'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'

defineOptions({ name: 'AdminArticlesPage' })

const page = useAdminPageContext()
const isActive = () => page.ready.value && page.activePanel.value === 'articles'
const { saving, exportBackup, newArticleRequested } = page
const {
  managedArticles,
  articleVersions,
  articleAutosaves,
  articlesLoaded,
  autosaveStatus,
  articleWorkflowOptions,
  articleWorkflowCounts,
  articleCategories,
  articleTags,
  filteredManagedArticles,
  articleSearchQuery,
  articleCategoryFilter,
  articleTagFilter,
  articleStateFilter,
  selectedArticleId,
  draftSlug,
  draftTitle,
  draftDescription,
  draftCoverUrl,
  coverValidationError,
  generatedDescription,
  descriptionGenerating,
  descriptionGenerationError,
  generateDescription,
  applyGeneratedDescription,
  clearGeneratedDescription,
  draftCategory,
  draftTags,
  draftDate,
  draftScheduledAt,
  draftLocked,
  draftPassword,
  removePassword,
  draftPinned,
  draftAiSummaryDisabled,
  draftWorkflowStatus,
  draftMarkdown,
  publishChecks,
  previewArticle,
  previewValue,
  previewPending,
  previewError,
  updateMarkdownPreview,
  refreshArticles,
  refreshArticleReliability,
  createArticle,
  selectArticle,
  saveDraft,
  forcePublishDraft,
  toggleArticleLock,
  toggleArticlePinned,
  setArticleWorkflowStatus,
  deleteArticle,
  restoreArticleVersion,
  selectArticleAutosave,
  deleteArticleAutosaveEntry
} = useAdminArticles({ ...page, isActive })

useAdminPageLoad('articles', async () => {
  await Promise.all([refreshArticles(), refreshArticleReliability()])
  await updateMarkdownPreview()
})

watch([isActive, newArticleRequested, articlesLoaded], ([active, requested, loaded]) => {
  if (!active || !requested || !loaded) return

  newArticleRequested.value = false
  createArticle()
}, { immediate: true, flush: 'post' })
</script>

<template>
  <AdminArticlesPanel
    v-model:article-search-query="articleSearchQuery"
    v-model:article-category-filter="articleCategoryFilter"
    v-model:article-tag-filter="articleTagFilter"
    v-model:article-state-filter="articleStateFilter"
    v-model:draft-title="draftTitle"
    v-model:draft-slug="draftSlug"
    v-model:draft-date="draftDate"
    v-model:draft-scheduled-at="draftScheduledAt"
    v-model:draft-category="draftCategory"
    v-model:draft-tags="draftTags"
    v-model:draft-description="draftDescription"
    v-model:draft-cover-url="draftCoverUrl"
    :cover-validation-error="coverValidationError"
    v-model:draft-workflow-status="draftWorkflowStatus"
    v-model:draft-locked="draftLocked"
    v-model:draft-password="draftPassword"
    v-model:remove-password="removePassword"
    v-model:draft-pinned="draftPinned"
    v-model:draft-ai-summary-disabled="draftAiSummaryDisabled"
    v-model:draft-markdown="draftMarkdown"
    :managed-articles="managedArticles"
    :filtered-managed-articles="filteredManagedArticles"
    :article-categories="articleCategories"
    :article-tags="articleTags"
    :article-workflow-options="articleWorkflowOptions"
    :article-workflow-counts="articleWorkflowCounts"
    :selected-article-id="selectedArticleId"
    :saving="saving"
    :preview-value="previewValue"
    :preview-pending="previewPending"
    :preview-error="previewError"
    :preview-article="previewArticle"
    :publish-checks="publishChecks"
    :article-versions="articleVersions"
    :article-autosaves="articleAutosaves"
    :autosave-status="autosaveStatus"
    :generated-description="generatedDescription"
    :description-generating="descriptionGenerating"
    :description-generation-error="descriptionGenerationError"
    @create-article="createArticle"
    @select-article="selectArticle"
    @toggle-article-lock="toggleArticleLock"
    @toggle-article-pinned="toggleArticlePinned"
    @set-article-workflow-status="setArticleWorkflowStatus"
    @delete-article="deleteArticle"
    @restore-article-version="restoreArticleVersion"
    @select-article-autosave="selectArticleAutosave"
    @delete-article-autosave="deleteArticleAutosaveEntry"
    @save-draft="saveDraft"
    @force-publish-draft="forcePublishDraft"
    @generate-description="generateDescription"
    @apply-generated-description="applyGeneratedDescription"
    @discard-generated-description="clearGeneratedDescription"
    @export-backup="exportBackup('articles')"
  />
</template>
