import { adminDatabaseModes } from '~~/shared/types/adminDatabase'
import type { AdminDatabaseMode } from '~~/shared/types/adminDatabase'
import { configureAdminDatabase } from '../../../utils/adminDatabaseRouter'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')
  const input = await readBody<{ mode?: AdminDatabaseMode, resumePostgres?: boolean } | null>(event)
  if (!input?.mode || !adminDatabaseModes.includes(input.mode) || (input.resumePostgres && input.mode !== 'postgres-fallback')) {
    throw createError({ statusCode: 400, data: { message: '请选择有效的数据库运行模式。' } })
  }
  return configureAdminDatabase(input.mode, input.resumePostgres === true)
})
