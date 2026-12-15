import { randomInt } from 'node:crypto'
import { parseMusicSource } from '~~/shared/utils/musicSource'
import type { MusicSource } from '~~/shared/utils/musicSource'
import { readLimitedRequestBody } from '../../utils/limitedRequestBody'

class PlaybackUnavailable extends Error {}

type QqTrack = {
  mid?: string
  title?: string
  name?: string
  album?: { mid?: string, pmid?: string }
}

const qqRequest = async <T>(module: string, method: string, param: object, signal: AbortSignal) => {
  const result = await $fetch<{ req_0?: { code?: number, data?: T } }>('https://u.y.qq.com/cgi-bin/musicu.fcg', {
    query: { data: JSON.stringify({
      comm: { uin: 0, format: 'json', ct: 23, cv: 0 },
      req_0: { module, method, param }
    }) },
    redirect: 'error', responseType: 'json', signal, retry: 0
  })
  if (result.req_0?.code !== 0 || !result.req_0.data) throw new PlaybackUnavailable()
  return result.req_0.data
}

const expandShareLink = async (source: MusicSource, signal: AbortSignal) => {
  if (source.kind !== 'short') return source
  const { provider } = source
  let current: MusicSource = source
  for (let hop = 0; current.kind === 'short' && hop < 3; hop++) {
    const response = await fetch(current.url, { redirect: 'manual', signal })
    const location = response.headers.get('location')
    await response.body?.cancel()
    if (response.status < 300 || response.status >= 400 || !location) break

    const target = URL.parse(location, current.url)
    const next = target && parseMusicSource(target.href)
    if (!next || next.url === current.url || (next.kind === 'short' ? next.provider : next.kind) !== provider) break
    current = next
  }
  if (current.kind === 'short' && provider === 'qq') {
    const { longUrl } = await qqRequest<{ longUrl?: string }>(
      'music.shortUrl.sUrl', 'ShortToLong', { shortUrl: current.url }, signal
    )
    const track = longUrl && parseMusicSource(longUrl)
    if (track && track.kind === 'qq') return track
  }
  return current
}

const neteaseAudioUrl = async (id: string, signal: AbortSignal) => {
  const source = `https://music.163.com/song/media/outer/url?id=${id}.mp3`
  const response = await fetch(source, { redirect: 'manual', headers: { Range: 'bytes=0-0' }, signal })
  const type = response.headers.get('content-type')
  const location = response.headers.get('location')
  await response.body?.cancel()
  if (response.ok && type?.startsWith('audio/')) return source

  const url = location && URL.parse(location, source)
  if (response.status < 300 || response.status >= 400 || !url ||
    !/^(?:[a-z\d-]+\.)*music\.126\.net$/i.test(url.hostname) || url.username || url.password || url.port ||
    !['http:', 'https:'].includes(url.protocol)) {
    throw new PlaybackUnavailable()
  }
  url.protocol = 'https:'
  return url.href
}

const neteaseTrackDetails = async (id: string, signal: AbortSignal) => {
  const result = await $fetch<{ songs?: { name?: string, album?: { picUrl?: string } }[] }>(
    'https://music.163.com/api/song/detail/',
    { query: { id, ids: JSON.stringify([id]) }, redirect: 'error', responseType: 'json', signal, retry: 0 }
  )
  const track = result.songs?.[0]
  if (!track?.name?.trim()) throw new PlaybackUnavailable()

  const cover = track.album?.picUrl && URL.parse(track.album.picUrl)
  if (cover && ['http:', 'https:'].includes(cover.protocol) && !cover.username && !cover.password && !cover.port &&
    /^(?:[a-z\d-]+\.)*music\.126\.net$/i.test(cover.hostname)) {
    cover.protocol = 'https:'
    cover.searchParams.set('param', '240y240')
    return { title: track.name, cover: cover.href }
  }
  return { title: track.name }
}

const qqTrack = async (id: string, signal: AbortSignal) => {
  const key = /^\d+$/.test(id) ? 'songid' : 'songmid'
  const result = await $fetch<{ data?: QqTrack[] }>('https://c.y.qq.com/v8/fcg-bin/fcg_play_single_song.fcg', {
    query: { format: 'json', [key]: id }, redirect: 'error', responseType: 'json', signal, retry: 0
  })
  return result.data?.[0]
}

const qqTrackDetails = async (id: string, signal: AbortSignal) => {
  const track = await qqTrack(id, signal)
  const title = track?.title?.trim() || track?.name?.trim()
  if (!title) throw new PlaybackUnavailable()

  const album = track?.album?.pmid || track?.album?.mid
  const cover = album && /^[a-z\d_]{6,28}$/i.test(album)
    ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${album}.jpg`
    : undefined
  return { title, cover }
}

const qqAudioUrl = async (id: string, signal: AbortSignal) => {
  let mid = id
  if (/^\d+$/.test(id)) {
    mid = (await qqTrack(id, signal))?.mid || ''
    if (!/^[a-z0-9]{6,24}$/i.test(mid)) throw new PlaybackUnavailable()
  }

  // Use the URL QQ Music grants to an anonymous listener.
  const stream = await qqRequest<{ sip?: string[], midurlinfo?: { purl?: string }[] }>(
    'music.vkey.GetVkey', 'UrlGetVkey',
    {
      guid: String(randomInt(1_000_000_000, 9_999_999_999)),
      songmid: [mid], songtype: [0], filename: [], uin: '0', loginflag: 0, platform: '23', h5to: 'speed'
    },
    signal
  )
  const path = stream.midurlinfo?.[0]?.purl
  if (!path) throw new PlaybackUnavailable()
  for (const host of stream.sip ?? []) {
    const url = URL.parse(path, host)
    if (url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.port &&
      (url.hostname === 'aqqmusic.tc.qq.com' || /^(?:[a-z\d-]+\.)+qqmusic\.qq\.com$/i.test(url.hostname))) {
      url.protocol = 'https:'
      return url.href
    }
  }
  throw new PlaybackUnavailable()
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')
  const body = await readLimitedRequestBody(event, 4096, () => createError({ statusCode: 413 }))
  let request: { url?: unknown, details?: unknown } | null
  try {
    request = JSON.parse(body.toString('utf8'))
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid music link' })
  }
  const source = typeof request?.url === 'string' ? parseMusicSource(request.url) : undefined
  if (!source || source.kind === 'link' || source.kind === 'audio') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid music link' })
  }
  const signal = AbortSignal.timeout(8_000)
  try {
    const resolved = await expandShareLink(source, signal)
    if (request?.details === true) {
      if (resolved.kind === 'netease') return await neteaseTrackDetails(resolved.id, signal)
      if (resolved.kind === 'qq') return await qqTrackDetails(resolved.id, signal)
      throw new PlaybackUnavailable()
    }
    if (resolved.kind === 'netease') return { url: await neteaseAudioUrl(resolved.id, signal) }
    if (resolved.kind === 'qq') return { url: await qqAudioUrl(resolved.id, signal) }
    throw new PlaybackUnavailable()
  } catch (error) {
    if (error instanceof PlaybackUnavailable) {
      const statusMessage = request?.details === true ? 'Music details unavailable' : 'Music playback unavailable'
      throw createError({ statusCode: 404, statusMessage })
    }
    throw createError({ statusCode: 502, statusMessage: 'Music service unavailable' })
  }
})
