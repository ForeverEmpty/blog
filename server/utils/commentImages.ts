import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import { resolve } from 'node:path'
import type { H3Event } from 'h3'
import sharp from 'sharp'
import { commentImageFormats, maxCommentImageBytes, maxCommentImageMiB } from '~~/shared/utils/commentLimits'
import { writeAtomicFile } from './atomicFile'

export const commentImageDirectory = '.data/comment-images'
export const isCommentImageName = (name: string) => /^[a-f0-9]{32}\.webp$/.test(name)
export const commentImageRoot = () => resolve(process.cwd(), commentImageDirectory)
export const commentImagePath = (name: string) => resolve(commentImageRoot(), name)

const maxImagePixels = 32_000_000
const maxOutputBytes = 4 * 1024 * 1024
const uploadWindow = 10 * 60 * 1000
const uploadAttempts = new Map<string, { count: number, expiresAt: number }>()
let activeEncodes = 0

const uploadError = (statusCode: number, message: string) => createError({ statusCode, data: { message } })
const imageTooLarge = () => uploadError(413, `单张图片不能超过 ${maxCommentImageMiB} MB。`)

const countUpload = (event: H3Event) => {
  const peer = getRequestIP(event) || 'unknown'
  const forwarded = getRequestHeader(event, 'x-real-ip') || ''
  const loopback = ['127.0.0.1', '::ffff:127.0.0.1', '::1'].includes(peer)
  // The documented local reverse proxy overwrites X-Real-IP.
  const ip = loopback && isIP(forwarded) ? forwarded : peer
  const now = Date.now()
  let entry = uploadAttempts.get(ip)
  if (!entry || entry.expiresAt <= now) {
    if (uploadAttempts.size >= 2048) {
      for (const [key, attempt] of uploadAttempts) {
        if (attempt.expiresAt <= now) uploadAttempts.delete(key)
      }
    }
    if (uploadAttempts.size >= 2048 && !uploadAttempts.has(ip)) {
      throw uploadError(429, '图片上传请求过多，请稍后重试。')
    }
    entry = { count: 0, expiresAt: now + uploadWindow }
    uploadAttempts.set(ip, entry)
  }
  if (entry.count >= 12) throw uploadError(429, '图片上传过于频繁，请稍后重试。')
  entry.count += 1
}

export const readCommentImageUpload = async (event: H3Event) => {
  if (getRequestHeader(event, 'content-type') !== 'application/octet-stream') {
    throw uploadError(415, '请选择图片后上传。')
  }
  if (Number(getRequestHeader(event, 'content-length')) > maxCommentImageBytes) throw imageTooLarge()
  countUpload(event)

  const request = event.node.req
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length
    if (bytes > maxCommentImageBytes) {
      request.resume()
      throw imageTooLarge()
    }
    chunks.push(chunk)
  }
  if (!bytes) throw uploadError(400, '图片文件为空。')
  return Buffer.concat(chunks, bytes)
}

const getRasterFormat = (bytes: Buffer) => {
  const prefix = bytes.toString('hex', 0, 8)
  if (prefix.startsWith('ffd8ff')) return 'jpeg'
  if (prefix === '89504e470d0a1a0a') return 'png'
  if (/^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6))) return 'gif'
  const tag = bytes.toString('ascii', 0, 4)
  if (tag === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  if (bytes.toString('ascii', 4, 8) === 'ftyp' && /^(avif|avis)$/.test(bytes.toString('ascii', 8, 12))) return 'heif'
}

export const saveCommentImage = async (bytes: Buffer) => {
  const format = getRasterFormat(bytes)
  if (!format) throw uploadError(415, `请选择 ${commentImageFormats} 图片。`)
  if (activeEncodes >= 4) throw uploadError(503, '图片处理繁忙，请稍后重试。')

  activeEncodes += 1
  let image: Buffer
  try {
    const pipeline = sharp(bytes, { animated: format === 'gif' || format === 'webp', limitInputPixels: maxImagePixels })
    const metadata = await pipeline.metadata()
    const frames = metadata.pages ?? 1
    if (metadata.format !== format || (metadata.width ?? 0) * (metadata.pageHeight ?? metadata.height ?? 0) * frames > maxImagePixels) {
      throw new Error('Invalid image format or pixel count')
    }
    if (frames === 1) pipeline.autoOrient()
    image = await pipeline.resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer()
  } catch {
    throw uploadError(422, '图片无法读取，或图片尺寸过大。请换一张图片重试。')
  } finally {
    activeEncodes -= 1
  }

  if (image.length > maxOutputBytes) throw uploadError(413, '图片压缩后仍然过大，请换一张较小的图片。')
  const name = `${createHash('sha256').update(image).digest('hex').slice(0, 32)}.webp`
  await writeAtomicFile(commentImagePath(name), image)
  return { url: `/comment-images/${name}` }
}
