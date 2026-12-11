import { getAdminDatabaseStatus } from '../../../utils/adminDatabaseRouter'

export default defineEventHandler((event) => {
  setHeader(event, 'cache-control', 'no-store')
  return getAdminDatabaseStatus()
})
