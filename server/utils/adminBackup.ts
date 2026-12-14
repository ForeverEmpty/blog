import { Buffer } from 'node:buffer'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'

import pg from 'pg'

import { inAdminDatabaseTransaction } from './adminDatabaseConnection'
import type { AdminDatabaseClient } from './adminDatabaseConnection'
import { withAdminDatabase } from './adminDatabaseRouter'
import { adminLogColumns, articleAutosaveColumns, articleVersionColumns, upsertDatabaseRows } from './adminDatabaseRows'
import { writeAtomicFile } from './atomicFile'
import { commentImageDirectory, commentImagePath, commentImageRoot, isCommentImageName } from './commentImages'
import { articlePasswordDirectory, articlePasswordRoot, isArticlePasswordFile, readArticlePassword } from './articlePasswordStore'
import { parseArticleMarkdown } from './adminStorage'

export type AdminBackupFile = {
  path: string
  encoding: 'utf8' | 'base64'
  content: string
}

export type AdminBackupDatabase = {
  walineComments: Record<string, unknown>[]
  adminLogs: Record<string, unknown>[]
  articleVersions: Record<string, unknown>[]
  articleAutosaves: Record<string, unknown>[]
  errors: string[]
}

export type AdminBackupPayload = {
  version: 1
  app: 'ChankoBlog'
  createdAt: string
  scope?: AdminBackupScope
  files: AdminBackupFile[]
  database?: AdminBackupDatabase
}

export type AdminBackupRestorePreviewFile = {
  path: string
  category: AdminBackupScope
  encoding: AdminBackupFile['encoding']
  bytes: number
  exists: boolean
  changed: boolean
}

export type AdminBackupRestorePreviewSection = {
  category: AdminBackupScope
  label: string
  count: number
  bytes: number
  createCount: number
  overwriteCount: number
  changedCount: number
  samplePaths: string[]
}

export type AdminBackupRestorePreview = {
  valid: boolean
  app: 'ChankoBlog'
  version: 1
  scope: AdminBackupScope
  createdAt: string
  fileCount: number
  totalBytes: number
  createCount: number
  overwriteCount: number
  changedCount: number
  unchangedCount: number
  sections: AdminBackupRestorePreviewSection[]
  files: AdminBackupRestorePreviewFile[]
  database: {
    walineComments: number
    adminLogs: number
    articleVersions: number
    articleAutosaves: number
    errors: string[]
  }
  warnings: string[]
  errors: string[]
}

export type AdminBackupScope =
  | 'full'
  | 'articles'
  | 'media'
  | 'projects'
  | 'friends'
  | 'about'
  | 'comments'
  | 'notifications'

type BackupRoot = {
  base: string
  relativeBase: string
  include: (absolutePath: string) => boolean
  encoding: AdminBackupFile['encoding']
}

const backupVersion = 1
const contentRoot = () => resolve(process.cwd(), 'content')
const dataRoot = () => resolve(process.cwd(), 'data')
const mediaRoot = () => resolve(process.cwd(), 'public', 'media')
const restorePointRoot = () => resolve(dataRoot(), 'backups')
const maxRestoreFileBytes = 40 * 1024 * 1024
const maxRestoreTotalBytes = 220 * 1024 * 1024
const allowedDataFiles = new Set([
  'admin-notifications.json',
  'comments.json',
  'friends.json',
  'notification-settings.json',
  'notifications.json',
  'projects.json',
  'views.json'
])
const allowedMediaExtensions = new Set([
  '.avif',
  '.gif',
  '.jpg',
  '.jpeg',
  '.mp3',
  '.mp4',
  '.ogg',
  '.png',
  '.svg',
  '.wav',
  '.webm',
  '.webp'
])
const { Client } = pg
const adminBackupScopes = new Set<AdminBackupScope>([
  'full',
  'articles',
  'media',
  'projects',
  'friends',
  'about',
  'comments',
  'notifications'
])
const backupScopeLabels: Record<AdminBackupScope, string> = {
  full: '完整',
  articles: '文章',
  media: '媒体',
  projects: '项目',
  friends: '友链',
  about: '关于',
  comments: '评论',
  notifications: '通知'
}

export const normalizeAdminBackupScope = (value: unknown): AdminBackupScope => (
  typeof value === 'string' && adminBackupScopes.has(value as AdminBackupScope)
    ? value as AdminBackupScope
    : 'full'
)

const getWalinePostgresConfig = () => ({
  connectionTimeoutMillis: 2_000,
  host: process.env.WALINE_POSTGRES_HOST || process.env.PG_HOST || '127.0.0.1',
  port: Number(process.env.WALINE_POSTGRES_PORT || process.env.PG_PORT || 5432),
  database: process.env.WALINE_POSTGRES_DB || process.env.PG_DB || 'waline',
  user: process.env.WALINE_POSTGRES_USER || process.env.PG_USER || 'waline',
  password: process.env.WALINE_POSTGRES_PASSWORD || process.env.PG_PASSWORD || 'waline-local-password'
})

const withBackupClient = async <T>(
  config: ReturnType<typeof getWalinePostgresConfig>,
  handler: (client: pg.Client) => Promise<T>
) => {
  const client = new Client(config)

  try {
    await client.connect()
    return await handler(client)
  } finally {
    await client.end().catch(() => {})
  }
}

const getBackupRoots = (scope: AdminBackupScope = 'full'): BackupRoot[] => [
  {
    base: contentRoot(),
    relativeBase: 'content',
    include: (absolutePath) => {
      if (extname(absolutePath).toLowerCase() !== '.md') {
        return false
      }

      const relativePath = relative(contentRoot(), absolutePath).replace(/\\/g, '/')

      if (scope === 'articles') {
        return relativePath.startsWith('blog/')
      }

      if (scope === 'about') {
        return relativePath === 'about.md'
      }

      return scope === 'full'
    },
    encoding: 'utf8'
  },
  {
    base: dataRoot(),
    relativeBase: 'data',
    include: (absolutePath) => {
      const relativePath = relative(dataRoot(), absolutePath).replace(/\\/g, '/')

      if (!allowedDataFiles.has(relativePath)) {
        return false
      }

      if (scope === 'projects') {
        return relativePath === 'projects.json'
      }

      if (scope === 'friends') {
        return relativePath === 'friends.json'
      }

      if (scope === 'comments') {
        return relativePath === 'comments.json'
      }

      if (scope === 'notifications') {
        return ['admin-notifications.json', 'notification-settings.json', 'notifications.json'].includes(relativePath)
      }

      if (scope === 'articles') {
        return relativePath === 'views.json'
      }

      return scope === 'full'
    },
    encoding: 'utf8'
  },
  {
    base: mediaRoot(),
    relativeBase: 'public/media',
    include: (absolutePath) => (
      (scope === 'full' || scope === 'media') &&
      allowedMediaExtensions.has(extname(absolutePath).toLowerCase())
    ),
    encoding: 'base64'
  },
  {
    base: commentImageRoot(),
    relativeBase: commentImageDirectory,
    include: (absolutePath) => (scope === 'full' || scope === 'comments') && isCommentImageName(relative(commentImageRoot(), absolutePath)),
    encoding: 'base64'
  }
]

const isInside = (base: string, target: string) => {
  const normalized = relative(base, target)

  return normalized === '' || (!normalized.startsWith('..') && !isAbsolute(normalized))
}

const readDirectoryFiles = async (root: BackupRoot, directory = root.base): Promise<AdminBackupFile[]> => {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])
  const files: AdminBackupFile[] = []

  for (const entry of entries) {
    const absolutePath = join(directory, entry.name)

    if (entry.isDirectory()) {
      if (root.relativeBase === 'data' && entry.name === 'backups') {
        continue
      }

      files.push(...await readDirectoryFiles(root, absolutePath))
      continue
    }

    if (!entry.isFile() || !root.include(absolutePath)) {
      continue
    }

    const relativePath = relative(root.base, absolutePath).split(sep).join('/')
    const content = root.encoding === 'base64'
      ? await readFile(absolutePath).then((buffer) => buffer.toString('base64'))
      : await readFile(absolutePath, 'utf8')

    files.push({
      path: `${root.relativeBase}/${relativePath}`,
      encoding: root.encoding,
      content
    })
  }

  return files
}

const readTableRows = async (client: AdminDatabaseClient, tableName: string) => {
  const result = await client.query(`SELECT * FROM ${tableName}`)

  return result.rows as Record<string, unknown>[]
}

const readOptionalTableRows = async (
  client: AdminDatabaseClient,
  tableName: string,
  errors: string[]
) => {
  try {
    return await readTableRows(client, tableName)
  } catch (error) {
    errors.push(`${tableName}: ${error instanceof Error ? error.message : 'read failed'}`)
    return []
  }
}

const createDatabaseBackup = async (scope: AdminBackupScope = 'full'): Promise<AdminBackupDatabase> => {
  const database: AdminBackupDatabase = {
    walineComments: [],
    adminLogs: [],
    articleVersions: [],
    articleAutosaves: [],
    errors: []
  }

  if (scope === 'full' || scope === 'comments') {
    try {
      database.walineComments = await withBackupClient(getWalinePostgresConfig(), (client) =>
        readOptionalTableRows(client, 'wl_comment', database.errors)
      )
    } catch (error) {
      database.errors.push(`waline: ${error instanceof Error ? error.message : 'connection failed'}`)
    }
  }

  if (scope === 'full' || scope === 'articles') {
    try {
      await withAdminDatabase(async (client) => {
        database.articleVersions = await readOptionalTableRows(client, 'article_versions', database.errors)
        database.articleAutosaves = await readOptionalTableRows(client, 'article_autosaves', database.errors)

        if (scope === 'full') {
          database.adminLogs = await readOptionalTableRows(client, 'admin_logs', database.errors)
        }
      })
    } catch (error) {
      database.errors.push(`admin: ${error instanceof Error ? error.message : 'connection failed'}`)
    }
  }

  return database
}

export const createAdminBackup = async (scope: AdminBackupScope = 'full'): Promise<AdminBackupPayload> => {
  const files = (await Promise.all(getBackupRoots(scope).map((root) => readDirectoryFiles(root))))
    .flat()
    .sort((a, b) => a.path.localeCompare(b.path))
  if (scope === 'full' || scope === 'articles') {
    const ids = new Set<string>()
    for (const file of files) {
      if (!file.path.startsWith('content/blog/')) continue
      const { locked, passwordId } = parseArticleMarkdown(file.content, file.path)
      if (locked && passwordId) ids.add(passwordId)
    }
    for (const id of ids) {
      const record = await readArticlePassword(id)
      if (!record) continue
      files.push({ path: `${articlePasswordDirectory}/${id}.json`, encoding: 'utf8', content: JSON.stringify(record) + '\n' })
    }
  }
  const database = await createDatabaseBackup(scope)

  return {
    version: backupVersion,
    app: 'ChankoBlog',
    createdAt: new Date().toISOString(),
    scope,
    files,
    database
  }
}

const assertBackupShape: (backup: unknown) => asserts backup is AdminBackupPayload = (backup) => {
  if (
    typeof backup !== 'object' ||
    backup === null ||
    (backup as AdminBackupPayload).version !== backupVersion ||
    (backup as AdminBackupPayload).app !== 'ChankoBlog' ||
    !Array.isArray((backup as AdminBackupPayload).files)
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid backup payload'
    })
  }
}

const resolveRestorePath = (filePath: string) => {
  if (
    !filePath ||
    filePath.includes('\0') ||
    filePath.includes('\\') ||
    filePath.split('/').some((part) => part === '..' || part === '')
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Unsafe backup file path'
    })
  }

  if (filePath.startsWith('content/blog/') && filePath.endsWith('.md')) {
    const target = resolve(process.cwd(), filePath)

    if (isInside(resolve(process.cwd(), 'content', 'blog'), target)) {
      return target
    }
  }

  if (filePath === 'content/about.md') {
    return resolve(process.cwd(), filePath)
  }

  if (filePath.startsWith('data/') && allowedDataFiles.has(filePath.slice('data/'.length))) {
    return resolve(process.cwd(), filePath)
  }

  if (filePath.startsWith(`${commentImageDirectory}/`)) {
    const name = filePath.slice(commentImageDirectory.length + 1)
    if (isCommentImageName(name)) return commentImagePath(name)
  }

  if (filePath.startsWith(`${articlePasswordDirectory}/`)) {
    const name = filePath.slice(articlePasswordDirectory.length + 1)
    if (isArticlePasswordFile(name)) return resolve(articlePasswordRoot(), name)
  }

  if (filePath.startsWith('public/media/') && allowedMediaExtensions.has(extname(filePath).toLowerCase())) {
    const target = resolve(process.cwd(), filePath)

    if (isInside(mediaRoot(), target)) {
      return target
    }
  }

  throw createError({
    statusCode: 400,
    statusMessage: `Unsupported backup file path: ${filePath}`
  })
}

const getBackupFileBytes = (file: AdminBackupFile) => {
  if (file.encoding === 'base64') {
    return Buffer.byteLength(file.content, 'base64')
  }

  return Buffer.byteLength(file.content, 'utf8')
}

const getBackupFileBuffer = (file: AdminBackupFile) => (
  file.encoding === 'base64'
    ? Buffer.from(file.content, 'base64')
    : Buffer.from(file.content, 'utf8')
)

const getBackupFileCategory = (filePath: string): AdminBackupScope => {
  if (filePath.startsWith('content/blog/') || filePath.startsWith(`${articlePasswordDirectory}/`)) {
    return 'articles'
  }

  if (filePath === 'content/about.md') {
    return 'about'
  }

  if (filePath.startsWith('public/media/')) {
    return 'media'
  }

  if (filePath === 'data/projects.json') {
    return 'projects'
  }

  if (filePath === 'data/friends.json') {
    return 'friends'
  }

  if (filePath === 'data/comments.json' || filePath.startsWith(`${commentImageDirectory}/`)) {
    return 'comments'
  }

  if (['data/admin-notifications.json', 'data/notification-settings.json', 'data/notifications.json'].includes(filePath)) {
    return 'notifications'
  }

  return 'full'
}

const validateRestoreFiles = (backup: AdminBackupPayload) => {
  let totalBytes = 0

  for (const file of backup.files) {
    if (
      typeof file.path !== 'string' ||
      typeof file.content !== 'string' ||
      (file.encoding !== 'utf8' && file.encoding !== 'base64')
    ) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Invalid backup file'
      })
    }

    const fileBytes = getBackupFileBytes(file)

    if (fileBytes > maxRestoreFileBytes) {
      throw createError({
        statusCode: 413,
        statusMessage: `Backup file is too large: ${file.path}`
      })
    }

    totalBytes += fileBytes

    if (totalBytes > maxRestoreTotalBytes) {
      throw createError({
        statusCode: 413,
        statusMessage: 'Backup payload is too large'
      })
    }

    resolveRestorePath(file.path)
  }

  return {
    totalBytes
  }
}

const getRestorePreviewFile = async (file: AdminBackupFile): Promise<AdminBackupRestorePreviewFile> => {
  const target = resolveRestorePath(file.path)
  const bytes = getBackupFileBytes(file)
  const existing = await readFile(target).catch(() => null)
  const incoming = getBackupFileBuffer(file)

  return {
    path: file.path,
    category: getBackupFileCategory(file.path),
    encoding: file.encoding,
    bytes,
    exists: existing !== null,
    changed: existing === null || !Buffer.from(existing).equals(incoming)
  }
}

const walineCommentColumns = new Set([
  'id',
  'pid',
  'rid',
  'user_id',
  'nick',
  'mail',
  'link',
  'ua',
  'ip',
  'comment',
  'url',
  'addr',
  'browser',
  'os',
  'status',
  'like',
  'sticky',
  'at',
  'objectid',
  'type',
  'label',
  'createdat',
  'updatedat',
  'insertedat'
])
const normalizeDatabaseRows = (rows: unknown) => (
  Array.isArray(rows)
    ? rows.filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null)
    : []
)

const restoreDatabaseBackup = async (database?: AdminBackupDatabase) => {
  if (!database) {
    return {
      walineComments: 0,
      adminLogs: 0,
      articleVersions: 0,
      articleAutosaves: 0
    }
  }

  const walineComments = normalizeDatabaseRows(database.walineComments)
  const adminLogs = normalizeDatabaseRows(database.adminLogs)
  const articleVersions = normalizeDatabaseRows(database.articleVersions)
  const articleAutosaves = normalizeDatabaseRows(database.articleAutosaves)

  if (walineComments.length > 0) {
    await withBackupClient(getWalinePostgresConfig(), (client) =>
      upsertDatabaseRows(client, 'wl_comment', walineComments, walineCommentColumns, ['id'])
    )
  }

  if (adminLogs.length > 0 || articleVersions.length > 0 || articleAutosaves.length > 0) {
    await withAdminDatabase(client => inAdminDatabaseTransaction(client, async () => {
      await upsertDatabaseRows(client, 'admin_logs', adminLogs, adminLogColumns, ['id'])
      await upsertDatabaseRows(client, 'article_versions', articleVersions, articleVersionColumns, ['id'])
      await upsertDatabaseRows(client, 'article_autosaves', articleAutosaves, articleAutosaveColumns, ['slug'])
    }))
  }

  return {
    walineComments: walineComments.length,
    adminLogs: adminLogs.length,
    articleVersions: articleVersions.length,
    articleAutosaves: articleAutosaves.length
  }
}

export const saveAdminRestorePoint = async () => {
  const backup = await createAdminBackup()
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filePath = resolve(restorePointRoot(), `restore-point-${timestamp}.json`)

  await mkdir(dirname(filePath), { recursive: true })
  await writeFile(filePath, `${JSON.stringify(backup, null, 2)}\n`, 'utf8')

  return {
    path: relative(process.cwd(), filePath).split(sep).join('/'),
    fileCount: backup.files.length
  }
}

export const restoreAdminBackup = async (backup: unknown) => {
  assertBackupShape(backup)
  validateRestoreFiles(backup)

  const restorePoint = await saveAdminRestorePoint()

  for (const file of backup.files) {
    const target = resolveRestorePath(file.path)
    const content = file.encoding === 'base64' ? getBackupFileBuffer(file) : file.content

    if (target === resolve(process.cwd(), 'data', 'views.json')) {
      await restoreArticleViews(content)
      continue
    }

    const privateFile = file.path.startsWith(`${articlePasswordDirectory}/`)
    await writeAtomicFile(target, content, privateFile ? 0o600 : undefined)
  }

  invalidatePublicArticleCache()

  const database = await restoreDatabaseBackup(backup.database)
  const restoredFileStats = await Promise.all(
    backup.files.map(async (file) => ({
      path: file.path,
      bytes: (await stat(resolveRestorePath(file.path))).size
    }))
  )

  return {
    restoredCount: backup.files.length,
    restoredBytes: restoredFileStats.reduce((total, item) => total + item.bytes, 0),
    restorePoint,
    database
  }
}

export const previewAdminBackupRestore = async (backup: unknown): Promise<AdminBackupRestorePreview> => {
  assertBackupShape(backup)

  const { totalBytes } = validateRestoreFiles(backup)
  const files = await Promise.all(backup.files.map(getRestorePreviewFile))
  const sections = Object.values(files.reduce((result, file) => {
    const current = result[file.category] || {
      category: file.category,
      label: backupScopeLabels[file.category],
      count: 0,
      bytes: 0,
      createCount: 0,
      overwriteCount: 0,
      changedCount: 0,
      samplePaths: []
    }

    current.count += 1
    current.bytes += file.bytes
    current.createCount += file.exists ? 0 : 1
    current.overwriteCount += file.exists ? 1 : 0
    current.changedCount += file.changed ? 1 : 0

    if (current.samplePaths.length < 6) {
      current.samplePaths.push(file.path)
    }

    result[file.category] = current

    return result
  }, {} as Record<AdminBackupScope, AdminBackupRestorePreviewSection>))
    .sort((a, b) => b.count - a.count)
  const database = backup.database

  return {
    valid: true,
    app: 'ChankoBlog',
    version: backupVersion,
    scope: backup.scope || 'full',
    createdAt: backup.createdAt,
    fileCount: files.length,
    totalBytes,
    createCount: files.filter((file) => !file.exists).length,
    overwriteCount: files.filter((file) => file.exists).length,
    changedCount: files.filter((file) => file.changed).length,
    unchangedCount: files.filter((file) => !file.changed).length,
    sections,
    files,
    database: {
      walineComments: normalizeDatabaseRows(database?.walineComments).length,
      adminLogs: normalizeDatabaseRows(database?.adminLogs).length,
      articleVersions: normalizeDatabaseRows(database?.articleVersions).length,
      articleAutosaves: normalizeDatabaseRows(database?.articleAutosaves).length,
      errors: Array.isArray(database?.errors) ? database.errors.map(String) : []
    },
    warnings: [
      files.some((file) => file.exists && file.changed) ? '恢复会覆盖当前同名文件。' : '',
      files.length === 0 ? '该备份不包含可恢复文件。' : '',
      database?.errors?.length ? '备份中包含数据库导出错误，相关记录可能不完整。' : ''
    ].filter(Boolean),
    errors: []
  }
}
