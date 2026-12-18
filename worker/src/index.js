const ORIGINS = new Set([
  'https://nobore.dev',
  'https://www.nobore.dev',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

// Serve song media only. The bucket remains private and this Worker is read only.
const PUBLIC_MEDIA_FILE = /^pack-[a-z0-9]+-(?:cover|background)\.png$|^pack-[a-z0-9]+-music\.ogg$/
const BATCH_PREFIXES = [
  ...Array.from({ length: 8 }, (_, index) => `batch-${index + 1}/`),
  ...Array.from({ length: 4 }, (_, index) => `DDR-A-batch-${String(index + 2).padStart(2, '0')}/`),
  ...Array.from({ length: 5 }, (_, index) => `DDR-A20-batch-${String(index + 1).padStart(2, '0')}/`),
  ...Array.from({ length: 2 }, (_, index) => `DDR-A20-plus-batch-${String(index + 1).padStart(2, '0')}/`),
  ...Array.from({ length: 4 }, (_, index) => `DDR-World-batch-${String(index + 1).padStart(2, '0')}/`),
  ...Array.from({ length: 6 }, (_, index) => `DDR-classic-batch-${String(index + 1).padStart(2, '0')}/`),
]

async function getObject(env, key, range) {
  for (const candidate of [key, ...BATCH_PREFIXES.map((prefix) => prefix + key)]) {
    const object = await env.SONGS.get(candidate, range ? { range } : undefined)
    if (object) return object
  }
  return null
}

async function headObject(env, key) {
  for (const candidate of [key, ...BATCH_PREFIXES.map((prefix) => prefix + key)]) {
    const object = await env.SONGS.head(candidate)
    if (object) return object
  }
  return null
}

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
    if (!PUBLIC_MEDIA_FILE.test(key)) return new Response('Not found', { status: 404, headers })

    const rangeHeaders = request.headers.has('If-Range') ? undefined : request.headers
    let object
    try {
      object =
        request.method === 'HEAD'
          ? await headObject(env, key)
          : await getObject(env, key, rangeHeaders)
    } catch (error) {
      if (error instanceof Error && error.message.endsWith('(10039)')) {
        const head = await headObject(env, key)
        if (!head) return new Response('Not found', { status: 404, headers })
        headers.set('Content-Range', `bytes */${head.size}`)
        return new Response('Range not satisfiable', { status: 416, headers })
      }
      throw error
    }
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

    const range = object.range
    if (
      range &&
      typeof range.offset === 'number' &&
      typeof range.length === 'number' &&
      range.length > 0 &&
      range.length < object.size
    ) {
      const { offset, length } = range
      headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`)
      headers.set('Content-Length', String(length))
      return new Response(object.body, { status: 206, headers })
    }

    return new Response(request.method === 'HEAD' ? null : object.body, { headers })
  },
}
