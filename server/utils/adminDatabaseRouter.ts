import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { adminDatabaseModes } from '~~/shared/types/adminDatabase'
import type { AdminDatabaseMode, AdminDatabaseStatus } from '~~/shared/types/adminDatabase'
import { writeAtomicFile } from './atomicFile'
import {
  adminSqliteFile, AdminPostgresConnectionError, AdminPostgresUnavailable, getSqliteAdminDatabase, inAdminDatabaseTransaction, withPostgresAdminDatabase
} from './adminDatabaseConnection'
import type { AdminDatabaseClient } from './adminDatabaseConnection'
import { adminLogColumns, articleAutosaveColumns, articleVersionColumns, upsertDatabaseRows } from './adminDatabaseRows'

type DatabaseSettings = { mode: AdminDatabaseMode, fallbackSince: string | null }
const settingsPath = () => resolve(process.cwd(), '.data', 'admin-database-settings.json')
const isSQLiteActive = (settings: DatabaseSettings) => (
  settings.mode === 'sqlite' || (settings.mode === 'postgres-fallback' && Boolean(settings.fallbackSince))
)
const toStatus = (settings: DatabaseSettings): AdminDatabaseStatus => ({
  ...settings,
  active: isSQLiteActive(settings) ? 'sqlite' : 'postgres',
  sqlitePath: adminSqliteFile
})

let pending: Promise<unknown> = Promise.resolve()
const serialize = <T>(task: () => Promise<T>) => {
  const result = pending.then(task)
  pending = result.catch(() => {})
  return result
}

const readSettings = async (): Promise<DatabaseSettings> => {
  try {
    const saved = JSON.parse(await readFile(settingsPath(), 'utf8')) as DatabaseSettings
    if (!adminDatabaseModes.includes(saved.mode)) throw new Error('Invalid admin database mode')

    return {
      mode: saved.mode,
      fallbackSince: saved.mode === 'postgres-fallback' && typeof saved.fallbackSince === 'string'
        ? saved.fallbackSince
        : null
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { mode: 'postgres', fallbackSince: null }
    throw error
  }
}

const saveSettings = async (settings: DatabaseSettings) => {
  await writeAtomicFile(settingsPath(), `${JSON.stringify(settings, null, 2)}\n`, 0o600)
  return toStatus(settings)
}

const readRows = async (client: AdminDatabaseClient, table: string) => (await client.query(`SELECT * FROM ${table}`)).rows
const deletionColumns = new Set(['slug', 'deleted_at'])

const mergeAdminRows = (source: AdminDatabaseClient, target: AdminDatabaseClient) => inAdminDatabaseTransaction(target, async () => {
  await upsertDatabaseRows(target, 'admin_logs', await readRows(source, 'admin_logs'), adminLogColumns, ['id'], { preserveExisting: true })
  await upsertDatabaseRows(target, 'article_versions', await readRows(source, 'article_versions'), articleVersionColumns, ['id'], { preserveExisting: true })
  await upsertDatabaseRows(target, 'article_autosaves', await readRows(source, 'article_autosaves'), articleAutosaveColumns, ['slug'], { timestampColumn: 'updated_at' })
  await upsertDatabaseRows(target, 'admin_autosave_deletions', await readRows(source, 'admin_autosave_deletions'), deletionColumns, ['slug'], { timestampColumn: 'deleted_at' })
  await target.query(`DELETE FROM article_autosaves WHERE EXISTS (
    SELECT 1 FROM admin_autosave_deletions AS deletion
    WHERE deletion.slug = article_autosaves.slug AND deletion.deleted_at >= article_autosaves.updated_at
  )`)
})

export const withAdminDatabase = <T>(run: (client: AdminDatabaseClient) => Promise<T>) => serialize(async () => {
  const settings = await readSettings()
  if (isSQLiteActive(settings)) return run(await getSqliteAdminDatabase())

  try {
    return await withPostgresAdminDatabase(run)
  } catch (error) {
    // Fail over on connection failures before a query can have been committed.
    if (settings.mode !== 'postgres-fallback' || !(error instanceof AdminPostgresUnavailable)) throw error

    const sqlite = await getSqliteAdminDatabase()
    await saveSettings({ ...settings, fallbackSince: new Date().toISOString() })
    return run(sqlite)
  }
})

export const getAdminDatabaseStatus = () => serialize(async () => toStatus(await readSettings()))

export const configureAdminDatabase = (mode: AdminDatabaseMode, resumePostgres: boolean) => serialize(async () => {
  const current = await readSettings()
  if (current.mode === mode && !resumePostgres) return toStatus(current)

  const fromSQLite = isSQLiteActive(current)
  const next: DatabaseSettings = { mode, fallbackSince: null }
  if (mode === 'sqlite') {
    const sqlite = await getSqliteAdminDatabase()
    if (!fromSQLite) {
      await withPostgresAdminDatabase(postgres => mergeAdminRows(postgres, sqlite)).catch(error => {
        if (!(error instanceof AdminPostgresConnectionError)) throw error
      })
    }
    return saveSettings(next)
  }

  try {
    await withPostgresAdminDatabase(async (postgres) => {
      if (fromSQLite) await mergeAdminRows(await getSqliteAdminDatabase(), postgres)
      if (mode === 'postgres-fallback') await mergeAdminRows(postgres, await getSqliteAdminDatabase())
    })
  } catch (error) {
    if (error instanceof AdminPostgresConnectionError && (resumePostgres || mode === 'postgres')) {
      throw createError({ statusCode: 503, data: { message: '暂时无法连接 PostgreSQL，数据库配置未变更。' } })
    }
    if (!(error instanceof AdminPostgresUnavailable)) throw error
    await getSqliteAdminDatabase()
    next.fallbackSince = current.fallbackSince || new Date().toISOString()
  }
  return saveSettings(next)
})
