<script setup lang="ts">
import AdminCommentsPanel from '~/components/admin/AdminCommentsPanel.vue'
import { useAdminComments } from '~/composables/admin/useAdminComments'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'

const page = useAdminPageContext()
const { saving, exportBackup } = page
const {
  commentsLoading,
  commentsError,
  commentRulesSaving,
  commentSearchQuery,
  commentStatusFilter,
  selectedCommentIds,
  commentModerationRules,
  filteredManagedComments,
  commentStats,
  commentModerationHitStats,
  refreshComments,
  refreshCommentModerationRules,
  saveCommentModerationRules,
  setCommentStatus,
  bulkSetCommentStatus,
  moderateComments,
  deleteComment,
  bulkDeleteComments
} = useAdminComments(page)

useAdminPageLoad('comments', async () => {
  await Promise.all([refreshComments(), refreshCommentModerationRules()])
})
</script>

<template>
  <AdminCommentsPanel
    v-model:comment-search-query="commentSearchQuery"
    v-model:comment-status-filter="commentStatusFilter"
    v-model:selected-comment-ids="selectedCommentIds"
    :comments="filteredManagedComments"
    :stats="commentStats"
    :moderation-hit-stats="commentModerationHitStats"
    v-model:moderation-rules="commentModerationRules"
    :saving="saving"
    :rules-saving="commentRulesSaving"
    :loading="commentsLoading"
    :error="commentsError"
    @refresh-comments="refreshComments"
    @save-moderation-rules="saveCommentModerationRules"
    @set-comment-status="setCommentStatus"
    @bulk-set-comment-status="bulkSetCommentStatus"
    @bulk-delete-comments="bulkDeleteComments"
    @moderate-comments="moderateComments"
    @delete-comment="deleteComment"
    @export-backup="exportBackup('comments')"
  />
</template>
