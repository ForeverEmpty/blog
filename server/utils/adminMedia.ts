import { createHash } from 'node:crypto'
import { link, lstat, mkdir, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path'

import {
  readAboutPage,
  readAdminNotificationEvents,
  readArticles,
  readFriends,
  readNotifications,
  readProjects,
  mutateArticle
} from './adminStorage'
import { rewriteMediaReferences } from './adminMediaReferences'
import { invalidatePublicAboutCache } from './publicAbout'
import { invalidatePublicArticleCache } from './publicArticles'

export type AdminMediaUsageSource = {
  type: 'article' | 'about' | 'project' | 'friend' | 'notification' | 'adminNotification'
  title: string
  location: string
  field: string
  href?: string
  snippet: string
}

type AdminMediaUsageContext = Omit<AdminMediaUsageSource, 'snippet'> & {
  text: string
}

export type AdminMediaAsset = {
  name: string
  url: string
  type: 'image' | 'video' | 'audio' | 'file'
  mime: string
  size: number
  updatedAt: string
  markdown: string
  usageCount: number
  usedBy: AdminMediaUsageSource[]
}

type UploadedMediaFile = {
  filename?: string
  type?: string
  data: Buffer
}

const mediaDir = () => resolve(process.cwd(), 'public', 'media')
const maxMediaFileSize = 30 * 1024 * 1024
const allowedMimeByExt: Record<string, string> = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.webp': 'image/webp'
}

const ensureMediaDir = async () => {
  await mkdir(mediaDir(), { recursive: true })
}

const sanitizeMediaBasename = (value: string) => (
  value
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'media'
)

const getMediaType = (mime: string): AdminMediaAsset['type'] => {
  if (mime.startsWith('image/')) {
    return 'image'
  }

  if (mime.startsWith('video/')) {
    return 'video'
  }

  if (mime.startsWith('audio/')) {
    return 'audio'
  }

  return 'file'
}

const getMediaMarkdown = (asset: Omit<AdminMediaAsset, 'markdown' | 'usageCount' | 'usedBy'>) => {
  if (asset.type === 'image') {
    return `![${asset.name}](${asset.url})`
  }

  if (asset.type === 'video') {
    return `::content-video{src="${asset.url}" title="${asset.name}"}`
  }

  if (asset.type === 'audio') {
    return `<audio controls src="${asset.url}"></audio>`
  }

  return `[${asset.name}](${asset.url})`
}

const normalizeText = (value: unknown) => String(value || '')

const createSnippet = (text: string, needle: string) => {
  const normalized = normalizeText(text)
  const index = normalized.toLowerCase().indexOf(needle.toLowerCase())

  if (index < 0) {
    return normalized.slice(0, 120)
  }

  const start = Math.max(0, index - 48)
  const end = Math.min(normalized.length, index + needle.length + 48)
  const prefix = start > 0 ? '...' : ''
  const suffix = end < normalized.length ? '...' : ''

  return `${prefix}${normalized.slice(start, end)}${suffix}`
}

const createUsageSource = (
  needles: string[],
  { text, ...source }: AdminMediaUsageContext
): AdminMediaUsageSource | null => {
  const needle = needles.find(value => text.includes(value))
  return needle ? { ...source, snippet: createSnippet(text, needle) } : null
}

const readMediaUsageContexts = async () => {
  const contexts: AdminMediaUsageContext[] = []
  const [articles, about, projects, friends, notifications, adminNotifications] = await Promise.all([
    readArticles().catch(() => []),
    readAboutPage().catch(() => null),
    readProjects().catch(() => []),
    readFriends().catch(() => []),
    readNotifications().catch(() => []),
    readAdminNotificationEvents().catch(() => [])
  ])

  for (const article of articles) {
    contexts.push({
      type: 'article',
      title: article.title,
      location: `文章 / ${article.slug}`,
      field: 'Markdown',
      href: `/blog/${article.slug}`,
      text: [
        article.title,
        article.description,
        article.markdown
      ].join('\n')
    })
    if (article.coverUrl) {
      contexts.push({
        type: 'article',
        title: article.title,
        location: `文章 / ${article.slug}`,
        field: '封面',
        href: `/blog/${article.slug}`,
        text: article.coverUrl
      })
    }
  }

  if (about) {
    contexts.push({
      type: 'about',
      title: about.title || '关于',
      location: '关于页',
      field: 'Markdown',
      href: '/about',
      text: [
        about.title,
        about.description,
        about.markdown
      ].join('\n')
    })
  }

  for (const project of projects) {
    contexts.push({
      type: 'project',
      title: project.name,
      location: `项目 / ${project.id}`,
      field: '封面或内容',
      href: '/projects',
      text: [
        project.name,
        project.description,
        project.coverUrl,
        project.sourceUrl,
        project.launchUrl,
        project.tags.join('\n')
      ].join('\n')
    })
  }

  for (const friend of friends) {
    contexts.push({
      type: 'friend',
      title: friend.name,
      location: `友链 / ${friend.id}`,
      field: '图标或简介',
      href: '/friends',
      text: [
        friend.name,
        friend.icon,
        friend.intro,
        friend.description,
        friend.url,
        friend.tags.join('\n')
      ].join('\n')
    })
  }

  for (const notification of notifications) {
    contexts.push({
      type: 'notification',
      title: notification.title,
      location: `前台通知 / ${notification.id}`,
      field: '内容或链接',
      href: notification.href || undefined,
      text: [
        notification.title,
        notification.body,
        notification.href,
        notification.hrefLabel
      ].join('\n')
    })
  }

  for (const notification of adminNotifications) {
    contexts.push({
      type: 'adminNotification',
      title: notification.title,
      location: `后台通知 / ${notification.id}`,
      field: '内容或链接',
      href: notification.href || undefined,
      text: [
        notification.title,
        notification.body,
        notification.href,
        notification.hrefLabel
      ].join('\n')
    })
  }

  return contexts
}

const readMediaUsageSources = (
  asset: Pick<AdminMediaAsset, 'name' | 'url' | 'markdown'>,
  contexts: AdminMediaUsageContext[]
) => {
  const needles = [asset.url, `/media/${asset.name}`, asset.markdown, asset.name]
  const usedBy: AdminMediaUsageSource[] = []

  for (const context of contexts) {
    const source = createUsageSource(needles, context)

    if (source) {
      usedBy.push(source)
    }
  }

  return usedBy
}

export const assertSafeMediaName = (name: string) => {
  if (!/^[\w\u4e00-\u9fa5.-]+$/u.test(name) || name.includes('..') || name.startsWith('.')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid media name'
    })
  }

  const ext = extname(name).toLowerCase()

  if (!allowedMimeByExt[ext]) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Unsupported media type'
    })
  }
}

const mediaFilePath = (name: string) => {
  assertSafeMediaName(name)

  const directory = mediaDir()
  const filePath = resolve(join(directory, name))
  const relativePath = relative(directory, filePath)

  if (relativePath.startsWith('..') || isAbsolute(relativePath)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid media path'
    })
  }

  return filePath
}

const getMediaFileInfo = (path: string) => lstat(path).catch((error: NodeJS.ErrnoException) => {
  if (error.code !== 'ENOENT') throw error
  return undefined
})

export const findUploadedMedia = async (name: string) => {
  const type = allowedMimeByExt[extname(name).toLowerCase()]
  if (!type) return

  const path = mediaFilePath(name)
  const info = await getMediaFileInfo(path)
  if (!info?.isFile()) return
  if (process.platform === 'win32' && basename(await realpath(path)) !== name) return
  return {
    path,
    meta: { type, size: info.size, mtime: info.mtime, etag: `W/"${info.size}-${info.mtimeMs}"` }
  }
}

const toAsset = async (name: string, usageContexts?: AdminMediaUsageContext[]): Promise<AdminMediaAsset> => {
  const ext = extname(name).toLowerCase()
  const mime = allowedMimeByExt[ext] || 'application/octet-stream'
  const fileStat = await stat(mediaFilePath(name))
  const baseAsset = {
    name,
    url: `/media/${encodeURIComponent(name)}`,
    type: getMediaType(mime),
    mime,
    size: fileStat.size,
    updatedAt: fileStat.mtime.toISOString()
  }

  const asset = {
    ...baseAsset,
    markdown: getMediaMarkdown(baseAsset)
  }
  const usedBy = readMediaUsageSources(asset, usageContexts ?? await readMediaUsageContexts())

  return {
    ...asset,
    usageCount: usedBy.length,
    usedBy
  }
}

export const readMediaAssets = async ({ type, includeUsage = true }: {
  type?: AdminMediaAsset['type']
  includeUsage?: boolean
} = {}) => {
  await ensureMediaDir()

  const [filenames, usageContexts] = await Promise.all([
    readdir(mediaDir()),
    includeUsage ? readMediaUsageContexts() : []
  ])
  const assets = await Promise.all(
    filenames
      .filter((filename) => {
        const mime = allowedMimeByExt[extname(filename).toLowerCase()]
        return mime && (!type || getMediaType(mime) === type)
      })
      .map((filename) => toAsset(filename, usageContexts).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error
        return null
      }))
  )

  return assets.filter(asset => asset !== null).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

let pendingMediaMutation: Promise<unknown> = Promise.resolve()
const mutateMedia = <T>(task: () => Promise<T>) => {
  const result = pendingMediaMutation.then(task)
  pendingMediaMutation = result.catch(() => {})
  return result
}

export const saveUploadedMedia = (file: UploadedMediaFile) => mutateMedia(async () => {
  if (!file.filename || !file.data?.length) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Media file is required'
    })
  }

  if (file.data.length > maxMediaFileSize) {
    throw createError({
      statusCode: 413,
      statusMessage: 'Media file is too large'
    })
  }

  const originalName = basename(file.filename)
  const ext = extname(originalName).toLowerCase()
  const expectedMime = allowedMimeByExt[ext]

  if (!expectedMime) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Unsupported media type'
    })
  }

  await ensureMediaDir()

  const nameHash = createHash('sha1').update(file.data).digest('hex').slice(0, 10)
  const stem = `${sanitizeMediaBasename(originalName)}-${Date.now().toString(36)}-${nameHash}`
  for (let suffix = 0; ; suffix += 1) {
    const name = `${stem}${suffix ? `-${suffix}` : ''}${ext}`
    try {
      await writeFile(mediaFilePath(name), file.data, { flag: 'wx' })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue
      throw error
    }
    return toAsset(name)
  }
})

const mediaNameConflict = () => createError({
  status: 409,
  statusText: 'Media filename already exists'
})

export const renameMediaAsset = (name: string, requestedName: string, siteUrls: string[]) => mutateMedia(async () => {
  const nextName = requestedName.trim()
  const source = mediaFilePath(name)
  const destination = mediaFilePath(nextName)
  const extension = extname(name)

  if (
    extname(nextName).toLowerCase() !== extension.toLowerCase() ||
    Buffer.byteLength(nextName, 'utf8') > 255 ||
    /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(nextName)
  ) {
    throw createError({ status: 400, statusText: 'Invalid new media filename' })
  }

  const [filenames, info] = await Promise.all([
    readdir(mediaDir()).catch((error: NodeJS.ErrnoException): string[] => {
      if (error.code !== 'ENOENT') throw error
      return []
    }),
    getMediaFileInfo(source)
  ])
  if (!info?.isFile() || !filenames.includes(name)) {
    throw createError({ status: 404, statusText: 'Media file not found' })
  }
  if (nextName === name) return toAsset(name)

  const normalizedName = nextName.toLowerCase()
  const diskConflict = filenames.some(item => item !== name && item.toLowerCase() === normalizedName)
  if (diskConflict) throw mediaNameConflict()

  const destinationInfo = await getMediaFileInfo(destination)
  if (destinationInfo && (
    normalizedName !== name.toLowerCase() || destinationInfo.ino !== info.ino || destinationInfo.dev !== info.dev
  )) throw mediaNameConflict()

  if (!destinationInfo) {
    // Both URLs can resolve while the references are being written, without replacing an existing file.
    await link(source, destination).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'EEXIST') throw mediaNameConflict()
      throw error
    })
  }

  try {
    await mutateArticle(() => rewriteMediaReferences(name, nextName, siteUrls, () =>
      destinationInfo ? rename(source, destination) : unlink(source)
    ))
  } catch (error) {
    // Keep both files if a concurrent edit prevented restoring all references.
    if (!destinationInfo && !(error instanceof AggregateError)) await unlink(destination)
    throw error
  } finally {
    invalidatePublicArticleCache()
    invalidatePublicAboutCache()
  }

  return toAsset(nextName)
})

export const deleteMediaAsset = (name: string) => mutateMedia(() => unlink(mediaFilePath(name)))
