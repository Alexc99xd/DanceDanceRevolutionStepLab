import { mkdirSync, writeFileSync, readFileSync, copyFileSync, statSync } from 'node:fs'
import type { Chart } from '../src/chart'
import { decodeGuide } from '../src/guides'
import { R2_MEDIA_PACKS } from '../src/mediaUrls'
import community from '../community.json'

const dir = process.env.STEPLAB_CATALOG
const charts: Chart[] = dir ? JSON.parse(readFileSync(dir + '/catalog.json', 'utf8')) : []
if (dir && !charts.length) throw Error('Empty catalog')
const ids = new Set<string>()
const packs = new Set<string>()
for (const { id, pack } of charts) {
  if (!pack || !/^pack-[a-z0-9]+$/.test(pack)) throw Error('Invalid pack')
  if (!id || !/^[-a-zA-Z0-9_]+$/.test(id) || ids.has(id)) throw Error('Invalid or duplicate chart ID')
  packs.add(pack)
  ids.add(id)
}
for (const { id, name, seed } of community as { id: string; name: string; seed: string }[]) {
  if (!/^community-[a-z0-9-]+$/.test(id) || ids.has(id) || !name.trim() || name.length > 80)
    throw Error('Check community ID or name')
  ids.add(id)
  decodeGuide(seed, id)
}

// Only ship original notes, community seeds and referenced song media.
mkdirSync('dist/guides', { recursive: true })
for (const pack of packs) {
  if (R2_MEDIA_PACKS.has(pack)) continue
  for (const suffix of ['-cover.png', '-background.png', '-music.ogg']) {
    const file = pack + suffix
    if (!statSync(dir + '/' + file).size) throw Error('Missing media for ' + pack)
    copyFileSync(dir + '/' + file, 'dist/guides/' + file)
  }
}
writeFileSync('dist/guides/catalog.json', JSON.stringify(charts))
writeFileSync('dist/guides/index.json', JSON.stringify(community))
const mediaPacks = [...packs].filter((pack) => !R2_MEDIA_PACKS.has(pack)).length
console.log(
  'Packaged ' + charts.length + ' charts; ' + mediaPacks + ' songs with media; ' +
    (packs.size - mediaPacks) + ' songs from R2',
)
