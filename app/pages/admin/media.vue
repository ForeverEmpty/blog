<script setup lang="ts">
import AdminMediaPanel from '~/components/admin/AdminMediaPanel.vue'
import { useAdminMedia } from '~/composables/admin/useAdminMedia'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'

const page = useAdminPageContext()
const { saving, exportBackup } = page
const {
  mediaUploading,
  mediaError,
  mediaAssets,
  refreshMedia,
  uploadMedia,
  renameMedia,
  deleteMedia,
  deleteSelectedMedia
} = useAdminMedia(page)

useAdminPageLoad('media', refreshMedia)
</script>

<template>
  <AdminMediaPanel
    :media-assets="mediaAssets"
    :saving="saving"
    :uploading="mediaUploading"
    :error="mediaError"
    :rename-media="renameMedia"
    @upload-media="uploadMedia"
    @delete-media="deleteMedia"
    @delete-selected-media="deleteSelectedMedia"
    @refresh-media="refreshMedia"
    @export-backup="exportBackup('media')"
  />
</template>
