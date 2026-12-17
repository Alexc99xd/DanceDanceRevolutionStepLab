const ORIGINS = new Set([
  'https://nobore.dev',
  'https://www.nobore.dev',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

// Pilot allowlist. Expand after the next batch of packs has been uploaded.
const PUBLIC_PACK_FILES = new Set([
  'pack-endymion.json',
  'pack-endymion-cover.png',
  'pack-endymion-background.png',
  'pack-endymion-music.ogg',
])

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    const headers = new Headers({
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, If-None-Match, If-Range',
      'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Length, Content-Range, ETag',
      Vary: 'Origin',
    })

    if (origin && !ORIGINS.has(origin)) return new Response('Origin not allowed', { status: 403 })
    if (origin) headers.set('Access-Control-Allow-Origin', origin)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response('Method not allowed', { status: 405, headers })
    }

    const key = new URL(request.url).pathname.slice(1)
    if (!PUBLIC_PACK_FILES.has(key)) return new Response('Not found', { status: 404, headers })

    const object =
      request.method === 'HEAD'
        ? await env.SONGS.head(key)
        : await env.SONGS.get(key, { range: request.headers })
    if (!object) return new Response('Not found', { status: 404, headers })

    object.writeHttpMetadata(headers)
    headers.set('Cache-Control', 'public, max-age=31536000, immutable')
    headers.set('Accept-Ranges', 'bytes')

    if (object.httpEtag) {
      headers.set('ETag', object.httpEtag)
      if (
        request.headers
          .get('If-None-Match')
          ?.split(',')
          .some((tag) => tag.trim() === '*' || tag.trim() === object.httpEtag)
      ) {
        return new Response(null, { status: 304, headers })
      }
    }

    if (object.range) {
      const { offset, length } = object.range
      headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`)
      headers.set('Content-Length', String(length))
      return new Response(object.body, { status: 206, headers })
    }

    return new Response(request.method === 'HEAD' ? null : object.body, { headers })
  },
}
