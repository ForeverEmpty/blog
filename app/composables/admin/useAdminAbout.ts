import type { ManagedAboutPage } from '~/types/admin'
import type { AdminPanelContext } from './types'
import { useAdminMarkdownPreview } from './useAdminMarkdownPreview'

export const useAdminAbout = ({ adminFetch, saving, setAdminNotice, isActive }: AdminPanelContext & { isActive: () => boolean }) => {
  const { data: sourceAbout, refresh: refreshSourceAbout } = useAsyncData('admin-api-about', () =>
    adminFetch<ManagedAboutPage>('/api/admin/about'),
    {
      server: false,
      immediate: false,
      default: () => ({
        title: '关于',
        description: '',
        markdown: ''
      })
    }
  )

  const aboutTitle = ref(sourceAbout.value.title)
  const aboutDescription = ref(sourceAbout.value.description)
  const aboutMarkdown = ref(sourceAbout.value.markdown)

  const aboutLoaded = ref(false)
  const { value: aboutPreviewValue, pending: aboutPreviewPending, error: aboutPreviewError, refresh: updateAboutMarkdownPreview } = useAdminMarkdownPreview(
    adminFetch,
    () => ({ markdown: aboutMarkdown.value, title: aboutTitle.value, description: aboutDescription.value }),
    isActive,
    '关于页预览生成失败。'
  )

  const refreshAboutContent = async () => {
    await refreshSourceAbout()
    const about = sourceAbout.value || {
      title: '关于',
      description: '',
      markdown: ''
    }

    aboutTitle.value = about.title
    aboutDescription.value = about.description
    aboutMarkdown.value = about.markdown
    aboutLoaded.value = true
  }

  const saveAbout = async () => {
    saving.value = true

    try {
      const about = await adminFetch<ManagedAboutPage>('/api/admin/about', {
        method: 'POST',
        body: {
          title: aboutTitle.value,
          description: aboutDescription.value,
          markdown: aboutMarkdown.value
        }
      })

      aboutTitle.value = about.title
      aboutDescription.value = about.description
      aboutMarkdown.value = about.markdown
      setAdminNotice('关于页已写入 content/about.md。')
    } catch {
      setAdminNotice('关于页保存失败。')
    } finally {
      saving.value = false
    }
  }

  return {
    aboutPreviewValue,
    aboutPreviewPending,
    aboutPreviewError,
    aboutTitle,
    aboutDescription,
    aboutMarkdown,
    aboutLoaded,
    refreshAboutContent,
    saveAbout,
    updateAboutMarkdownPreview
  }
}
