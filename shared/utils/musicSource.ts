export const musicProviders = {
  netease: '网易云音乐',
  qq: 'QQ 音乐'
} as const

type MusicProvider = keyof typeof musicProviders

export type MusicSource =
  | { kind: 'audio' | 'link', url: string }
  | { kind: 'short', provider: MusicProvider, url: string }
  | { kind: 'netease', id: string, url: string }
  | { kind: 'qq', id: string, url: string }

const audioExtension = /\.(?:mp3|m4a|aac|wav|ogg|opus|flac|webm)$/i
const trackId = /^\d{1,20}$/
const qqMid = /^[a-z0-9]{6,24}$/i
const shortToken = /^[a-z0-9_-]{1,80}$/i

const parseUrl = (value: string, base?: string | URL) => {
  try {
    return new URL(value, base)
  } catch {
    return undefined
  }
}

const parseMediaUrl = (value?: string) => {
  const input = value?.trim()
  if (!input || input.length > 2048 || /[\u0000-\u001f\\]/.test(input)) return

  const local = /^\/(?!\/)/.test(input)
  const url = parseUrl(input, local ? 'https://local.invalid' : undefined)
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) return
  return { url, local }
}

export const parseMusicCover = (value?: string) => {
  const media = parseMediaUrl(value)
  if (!media) return
  return media.local ? media.url.pathname + media.url.search : media.url.href
}

export const parseMusicSource = (value: string): MusicSource | undefined => {
  const media = parseMediaUrl(value)
  if (!media) return
  const { url, local } = media
  if (local) {
    return audioExtension.test(url.pathname)
      ? { kind: 'audio', url: url.pathname + url.search }
      : undefined
  }
  if (audioExtension.test(url.pathname)) return { kind: 'audio', url: url.href }

  const host = url.hostname
  if (url.port) return

  if (host === '163cn.tv' && shortToken.test(url.pathname.slice(1))) {
    return { kind: 'short', provider: 'netease', url: `https://163cn.tv${url.pathname}` }
  }
  if ((host === 'c.y.qq.com' || host === 'c6.y.qq.com') && url.pathname === '/base/fcgi-bin/u') {
    const token = url.searchParams.get('__') || ''
    if (shortToken.test(token)) {
      return { kind: 'short', provider: 'qq', url: `https://${host}/base/fcgi-bin/u?__=${token}` }
    }
  }
  if (host === 'music.163.com' || host === 'y.music.163.com') {
    const page = url.hash.startsWith('#/') ? parseUrl(url.hash.slice(1), url) : url
    const id = page?.searchParams.get('id') || ''
    if (trackId.test(id) && (
      /^\/(?:[mf]\/)?song\/?$/.test(page?.pathname || '') ||
      (page?.pathname === '/outchain/player' && page.searchParams.get('type') === '2')
    )) {
      return { kind: 'netease', id, url: `https://music.163.com/song?id=${id}` }
    }
  }
  if (host === 'y.qq.com' || host === 'i.y.qq.com') {
    const songPage = url.pathname.match(/\/(?:songDetail|detail\/song|song)\/([a-z\d]+?)(?:\.html)?\/?$/i)
    const sharePage = url.pathname === '/v8/playsong.html' || url.pathname === '/n2/m/outchain/player/index.html'
    const token = sharePage && url.searchParams.get('shorttag')
    if (token && shortToken.test(token)) {
      return { kind: 'short', provider: 'qq', url: `https://c.y.qq.com/base/fcgi-bin/u?__=${token}` }
    }
    const id = sharePage
      ? url.searchParams.get('songmid') || url.searchParams.get('songid') || ''
      : songPage?.[1] || ''
    if (trackId.test(id) || qqMid.test(id)) {
      const canonical = trackId.test(id)
        ? `https://i.y.qq.com/v8/playsong.html?songid=${id}&songtype=0`
        : `https://y.qq.com/n/ryqq/songDetail/${id}`
      return { kind: 'qq', id, url: canonical }
    }
  }
  return { kind: 'link', url: url.href }
}
