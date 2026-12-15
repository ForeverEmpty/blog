const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null
)

export const getHttpErrorStatus = (error: unknown): number | undefined => {
  if (!isRecord(error)) return
  if (typeof error.status === 'number') return error.status
  if (isRecord(error.response) && typeof error.response.status === 'number') return error.response.status

  // Nitro 2 and older upstream services still use this field in errors.
  if (typeof error.statusCode === 'number') return error.statusCode
}
