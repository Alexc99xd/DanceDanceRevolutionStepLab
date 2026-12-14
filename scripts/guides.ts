import { mkdirSync, writeFileSync } from 'node:fs'
import { Chart, turned, turns, defaultOptions } from '../src/chart'
import { decodeGuide, routeKey } from '../src/guides'
import { solve } from '../src/solver'
import charts from '../src/samples.json'
import community from '../community.json'

mkdirSync('dist/guides', { recursive: true })
const ids = new Set<string>()
function save(chart: Chart) {
  const opts = chart.settings ?? defaultOptions
  const id = chart.id
  if (ids.has(id) || !/^[-~a-zA-Z0-9_]+$/.test(id)) throw Error('Invalid or duplicate guide ID')
  ids.add(id)
  writeFileSync(
    'dist/guides/' + id + '.json',
    JSON.stringify({ key: routeKey(chart, opts), rows: solve(chart, opts) }),
  )
}
for (const chart of charts as Chart[]) for (const turn of turns) save(turned(chart, turn))
for (const { id, name, seed } of community as { id: string; name: string; seed: string }[]) {
  if (!/^community-[a-z0-9-]+$/.test(id) || !name.trim() || name.length > 80)
    throw Error('Check community ID or name')
  save(decodeGuide(seed, id))
}
writeFileSync('dist/guides/index.json', JSON.stringify(community))
console.log('Built ' + ids.size + ' practice guides')
