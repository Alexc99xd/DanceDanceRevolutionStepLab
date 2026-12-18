const R2_MEDIA_BASE = 'https://steplab-media.alexc99xd.workers.dev'

export function packMediaUrl(pack: string, suffix: string) {
  return suffix.endsWith('.png')
    ? `./guides/${pack}${suffix}`
    : `${R2_MEDIA_BASE}/${pack}${suffix}`
}
