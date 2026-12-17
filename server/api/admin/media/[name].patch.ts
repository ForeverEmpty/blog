import { renameMediaAsset } from '../../../utils/adminMedia'

export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'name', { decode: true }) || ''
  const body = await readBody<{ name?: unknown }>(event)
  if (typeof body?.name !== 'string') {
    throw createError({ status: 400, statusText: 'New media filename is required' })
  }

  const asset = await renameMediaAsset(name, body.name, [
    getRequestURL(event).origin,
    useRuntimeConfig(event).public.siteUrl
  ])
  if (asset.name !== name) {
    await writeAdminLog({
      action: 'media.rename',
      targetType: 'media',
      targetId: asset.name,
      message: `重命名媒体：${name} → ${asset.name}`,
      payload: { before: name, after: asset.name }
    }).catch(() => {})
  }
  return asset
})
