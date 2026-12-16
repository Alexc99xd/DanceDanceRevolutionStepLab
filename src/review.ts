import { type Chart, measure } from './chart'
import { type Row, techniqueWeights } from './solver'

export type Card = {
  chart: string
  id: string
  name: string
  start: number
  end: number
  focus?: string
  hidden?: boolean
}

// Manual saves have standalone IDs. Old generated cards used a chart prefix.
export function restoreCards(saved: Card[]) {
  return saved
    .filter((a) => a.hidden || !a.id.startsWith(a.chart + ':'))
    .map(({ chart, id, name, start, end, hidden }) => ({ chart, id, name, start, end, hidden }))
}

export function suggestions(c: Chart, rows: Row[]): Card[] {
  const measures = new Map<number, { peak: number; load: number; focus: string }>()
  for (const r of rows) {
    const score = r.factors?.Technical ?? 0
    if (score < 3 || r.hits.some((h) => h.cue === 'ghost')) continue
    const focus =
      r.tags.find((t) => Object.hasOwn(techniqueWeights, t) && t !== 'Shock') ??
      (score >= 5 && r.tags.includes('Jump') ? 'Jump' : undefined)
    if (!focus) continue
    const index = Math.floor(r.beat / 4)
    const stat = measures.get(index) ?? { peak: 0, load: 0, focus }
    stat.load += score
    if (score > stat.peak) {
      stat.focus = focus
      stat.peak = score
    }
    measures.set(index, stat)
  }
  // Start at the strongest turn or switch, then follow connected technical
  // measures on either side. Limit each loop to four measures, with no overlap.
  const rank = ({ peak, load }: { peak: number; load: number }) => peak + Math.min(load / 20, 2)
  const cards: Card[] = []
  for (const [index, stat] of [...measures].sort((a, b) => rank(b[1]) - rank(a[1]))) {
    if (!measures.has(index) || stat.peak < 4) continue
    let start = index,
      end = index + 1
    while (end - start < 4) {
      const left = measures.get(start - 1),
        right = measures.get(end)
      if (!left && !right) break
      if (left && (!right || rank(left) >= rank(right))) start--
      else end++
    }
    for (let i = start; i < end; i++) measures.delete(i)
    const range = 'M' + measure(c, start * 4) + (end > start + 1 ? '–' + measure(c, end * 4 - 1) : '')
    cards.push({
      chart: c.id,
      id: c.id + ':technical:' + start + '-' + end,
      start: start * 4,
      end: end * 4,
      focus: stat.focus,
      name: stat.focus + ' · ' + range,
    })
    if (cards.length === 6) break
  }
  return cards
}
