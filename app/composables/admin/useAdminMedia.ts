import type { ManagedMediaAsset } from '~/types/admin'
import type { AdminEditContext } from './types'

export const useAdminMedia = ({ adminFetch, saving, setAdminNotice, refreshLogs, requestAdminConfirmation }: AdminEditContext) => {
  const { data: sourceMediaAssets, refresh: refreshSourceMediaAssets } = useAsyncData('admin-api-media', () =>
    adminFetch<ManagedMediaAsset[]>('/api/admin/media').catch(() => []),
    {
      server: false,
      immediate: false,
      default: () => []
    }
  )

  const mediaUploading = ref(false)
  const mediaError = ref('')
  const mediaAssets = ref<ManagedMediaAsset[]>(sourceMediaAssets.value)

  const mediaLoaded = ref(false)

  const refreshMedia = async () => {
    mediaError.value = ''

    try {
      await refreshSourceMediaAssets()
      mediaAssets.value = sourceMediaAssets.value || []
      mediaLoaded.value = true
    } catch {
      mediaError.value = '媒体读取失败，请检查 public/media 权限或服务端日志。'
    }
  }

  const uploadMedia = async (files: File[]) => {
    if (files.length === 0 || mediaUploading.value) {
      return
    }

    mediaUploading.value = true
    mediaError.value = ''

    try {
      const formData = new FormData()

      for (const file of files) {
        formData.append('files', file)
      }

      const uploaded = await adminFetch<ManagedMediaAsset[]>('/api/admin/media', {
        method: 'POST',
        body: formData
      })

      const uploadedNames = new Set(uploaded.map((asset) => asset.name))
      mediaAssets.value = [...uploaded, ...mediaAssets.value.filter((asset) => !uploadedNames.has(asset.name))]
      void refreshLogs()
      setAdminNotice(`已上传 ${uploaded.length} 个媒体文件。`)
    } catch {
      mediaError.value = '媒体上传失败，仅支持图片、视频和音频，单文件最大 30MB。'
    } finally {
      mediaUploading.value = false
    }
  }

  const deleteMedia = async (asset: ManagedMediaAsset) => {
    const confirmed = await requestAdminConfirmation({
      title: '删除媒体文件',
      message: `确定删除 ${asset.name}？\n媒体文件删除后不能直接撤销，只能通过备份恢复。`,
      confirmLabel: '删除媒体'
    })

    if (!confirmed) {
      return
    }

    saving.value = true
    mediaError.value = ''

    try {
      await adminFetch(`/api/admin/media/${encodeURIComponent(asset.name)}`, {
        method: 'DELETE'
      })
      mediaAssets.value = mediaAssets.value.filter((item) => item.name !== asset.name)
      void refreshLogs()
      setAdminNotice('媒体文件已删除。')
    } catch {
      mediaError.value = '媒体删除失败。'
    } finally {
      saving.value = false
    }
  }

  const deleteSelectedMedia = async (assets: ManagedMediaAsset[]) => {
    if (assets.length === 0) {
      return
    }

    const confirmed = await requestAdminConfirmation({
      title: '批量删除媒体文件',
      message: `确定删除选中的 ${assets.length} 个媒体文件？\n媒体文件删除后不能直接撤销，只能通过备份恢复。`,
      confirmLabel: '批量删除'
    })

    if (!confirmed) {
      return
    }

    saving.value = true
    mediaError.value = ''

    try {
      await Promise.all(
        assets.map((asset) => adminFetch(`/api/admin/media/${encodeURIComponent(asset.name)}`, {
          method: 'DELETE'
        }))
      )

      const deletedNames = new Set(assets.map((asset) => asset.name))
      mediaAssets.value = mediaAssets.value.filter((item) => !deletedNames.has(item.name))
      void refreshLogs()
      setAdminNotice(`已删除 ${assets.length} 个媒体文件。`)
    } catch {
      mediaError.value = '媒体批量删除失败。'
    } finally {
      saving.value = false
    }
  }

  return {
    mediaUploading,
    mediaError,
    mediaAssets,
    mediaLoaded,
    refreshMedia,
    uploadMedia,
    deleteMedia,
    deleteSelectedMedia
  }
}
