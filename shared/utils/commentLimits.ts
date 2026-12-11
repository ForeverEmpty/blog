export const maxCommentLength = 6_000
export const maxCommentImageMiB = 8
export const maxCommentImageBytes = maxCommentImageMiB * 1024 * 1024
export const commentImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'] as const
export const commentImageFormats = 'JPEG、PNG、WebP、GIF 或 AVIF'
