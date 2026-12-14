import type { H3Event } from 'h3'

export const readLimitedRequestBody = async (event: H3Event, limit: number, tooLarge: () => Error) => {
  if (Number(getRequestHeader(event, 'content-length')) > limit) throw tooLarge()

  const request = event.node.req
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length
    if (bytes > limit) {
      request.resume()
      throw tooLarge()
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, bytes)
}
