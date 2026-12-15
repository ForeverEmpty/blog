export const parseUrl = (value: string, base?: string | URL) => {
  try {
    return new URL(value, base)
  } catch {
    return undefined
  }
}

export const parseMediaUrl = (value: unknown) => {
  if (typeof value !== 'string') return
  const input = value.trim()
  if (!input || input.length > 2048 || /[\u0000-\u001f\\]/.test(input)) return

  const local = /^\/(?!\/)/.test(input)
  const url = parseUrl(input, local ? 'https://local.invalid' : undefined)
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) return
  if (local && url.pathname.startsWith('//')) return
  return { url, local }
}

export const normalizeMediaUrl = (value: unknown) => {
  const media = parseMediaUrl(value)
  if (!media) return
  return media.local ? media.url.pathname + media.url.search : media.url.href
}
