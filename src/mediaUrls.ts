export const R2_MEDIA_PACKS = new Set(['pack-endymion'])

const R2_MEDIA_BASE = 'https://steplab-media.alexc99xd.workers.dev'

export function packMediaUrl(pack: string, suffix: string) {
  if (R2_MEDIA_PACKS.has(pack)) return `${R2_MEDIA_BASE}/${pack}${suffix}`
  return `./guides/${pack}${suffix}`
}
