<script setup lang="ts">
import AdminAboutPanel from '~/components/admin/AdminAboutPanel.vue'
import { useAdminAbout } from '~/composables/admin/useAdminAbout'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'

defineOptions({ name: 'AdminAboutPage' })

const page = useAdminPageContext()
const { saving, exportBackup } = page
const {
  aboutPreviewValue,
  aboutPreviewPending,
  aboutPreviewError,
  aboutTitle,
  aboutDescription,
  aboutMarkdown,
  refreshAboutContent,
  saveAbout,
  updateAboutMarkdownPreview
} = useAdminAbout({ ...page, isActive: () => page.ready.value && page.activePanel.value === 'about' })

useAdminPageLoad('about', async () => {
  await refreshAboutContent()
  await updateAboutMarkdownPreview()
})
</script>

<template>
  <AdminAboutPanel
    v-model:about-title="aboutTitle"
    v-model:about-description="aboutDescription"
    v-model:about-markdown="aboutMarkdown"
    :saving="saving"
    :preview-value="aboutPreviewValue"
    :preview-pending="aboutPreviewPending"
    :preview-error="aboutPreviewError"
    @save-about="saveAbout"
    @export-backup="exportBackup('about')"
  />
</template>
